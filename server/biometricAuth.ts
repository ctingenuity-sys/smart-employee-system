import crypto from 'crypto';
import type { Request, Response, Router } from 'express';
import express from 'express';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';

const FIREBASE_PROJECT_ID =
  (process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || 'radiology-schedule-1ffba').trim();

const HOSPITAL_LAT = 21.584135549676002;
const HOSPITAL_LNG = 39.208052479784165;
const ALLOWED_RADIUS_KM = 0.08; // 80 meters
const MAX_ALLOWED_GPS_ACCURACY_M = 200;
const CHALLENGE_TTL_MS = 2 * 60 * 1000;

const SIGNING_SECRET = (() => {
  const envSecret = (process.env.ATTENDANCE_SIGNING_SECRET || '').trim();
  if (envSecret) return Buffer.from(envSecret, 'utf8');
  return crypto.randomBytes(32);
})();

interface ChallengeRecord {
  nonce: string;
  challenge: string;
  uid: string;
  purpose: 'register' | 'auth' | 'live_check' | 'reg_session';
  rpID: string;
  expiresAt: number;
}

const challengeStore = new Map<string, ChallengeRecord>();

// Periodic cleanup of expired challenges
setInterval(() => {
  const now = Date.now();
  for (const [key, rec] of challengeStore.entries()) {
    if (rec.expiresAt <= now) {
      challengeStore.delete(key);
    }
  }
}, 60 * 1000).unref();

// --- Google Public Key Cert Cache for Firebase ID Token Verification ---
let cachedCerts: Record<string, string> = {};
let certCacheExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certCacheExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certCacheExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeJwtPart(part: string): any {
  const jsonStr = Buffer.from(part, 'base64url').toString('utf8');
  return JSON.parse(jsonStr);
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  idToken: string;
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedFirebaseUser> {
  const authHeader = req.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw Object.assign(new Error('Missing authorization bearer token'), { status: 401 });
  }

  const idToken = match[1].trim();
  const segments = idToken.split('.');
  if (segments.length !== 3) {
    throw Object.assign(new Error('Invalid JWT format'), { status: 401 });
  }

  const [headerB64, payloadB64, sigB64] = segments;
  let header: any;
  let payload: any;
  try {
    header = decodeJwtPart(headerB64);
    payload = decodeJwtPart(payloadB64);
  } catch {
    throw Object.assign(new Error('Malformed JWT token'), { status: 401 });
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw Object.assign(new Error('Unsupported JWT algorithm or missing key ID'), { status: 401 });
  }

  const certs = await getFirebasePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    // Force refresh once in case keys just rotated
    certCacheExpiresAt = 0;
    const refreshed = await getFirebasePublicCerts();
    certPem = refreshed[header.kid];
  }

  if (!certPem) {
    throw Object.assign(new Error('Invalid token signing key'), { status: 401 });
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    throw Object.assign(new Error('Invalid token signature'), { status: 401 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw Object.assign(new Error('Token audience mismatch'), { status: 401 });
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw Object.assign(new Error('Token issuer mismatch'), { status: 401 });
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw Object.assign(new Error('Missing token subject'), { status: 401 });
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw Object.assign(new Error('Session token expired'), { status: 401 });
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw Object.assign(new Error('Invalid token issued-at time'), { status: 401 });
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    idToken,
  };
}

// --- Origin & RP ID Helpers ---
function getRequestHostAndOrigins(req: Request) {
  let rawHost = (req.get('x-forwarded-host') || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  const reqOrigin = req.get('origin');

  // If behind a proxy that rewrote Host to loopback without forwarding x-forwarded-host,
  // derive the public host from the HTTPS Origin header so WebAuthn rpID matches the browser.
  if (
    (rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1') || rawHost.startsWith('0.0.0.0')) &&
    reqOrigin &&
    reqOrigin.startsWith('https://')
  ) {
    try {
      rawHost = new URL(reqOrigin).host;
    } catch {}
  }

  const rpID = rawHost.split(':')[0];
  const isLocal = rpID === 'localhost' || rpID === '127.0.0.1';

  const expectedOrigins = new Set<string>([
    `https://${rawHost}`,
    `https://${rpID}`,
  ]);

  if (isLocal) {
    expectedOrigins.add(`http://${rawHost}`);
    expectedOrigins.add(`http://${rpID}`);
  }

  if (process.env.APP_URL) {
    try {
      expectedOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {}
  }

  const expectedTopOrigins = [
    'https://aistudio.google.com',
    'https://makersuite.google.com',
    ...Array.from(expectedOrigins),
  ];

  return {
    rpID,
    expectedOrigins: Array.from(expectedOrigins),
    expectedTopOrigins,
  };
}

function enforceSameSiteOrigin(req: Request, expectedOrigins: string[]) {
  const origin = req.get('origin');
  if (origin && !expectedOrigins.includes(origin)) {
    throw Object.assign(new Error(`Origin not allowed: ${origin}`), { status: 403 });
  }
}

// --- HMAC Signed Token Helpers ---
function signChallengeToken(record: ChallengeRecord): string {
  const payloadB64 = Buffer.from(JSON.stringify(record), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function consumeChallengeToken(
  token: string,
  expectedUid: string,
  expectedPurpose: ChallengeRecord['purpose'],
  expectedRpID: string
): ChallengeRecord {
  if (!token || typeof token !== 'string') {
    throw Object.assign(new Error('Missing biometric challenge token'), { status: 400 });
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw Object.assign(new Error('Invalid challenge token format'), { status: 400 });
  }
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payloadB64)
    .digest();
  const providedSig = Buffer.from(sigB64, 'base64url');

  if (
    expectedSig.length !== providedSig.length ||
    !crypto.timingSafeEqual(expectedSig, providedSig)
  ) {
    throw Object.assign(new Error('Tampered biometric challenge token'), { status: 400 });
  }

  const record = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as ChallengeRecord;
  if (record.expiresAt <= Date.now()) {
    challengeStore.delete(record.nonce);
    throw Object.assign(new Error('انتهت مهلة التحقق من البصمة. يرجى المحاولة مرة أخرى.'), { status: 400 });
  }
  if (record.uid !== expectedUid || record.purpose !== expectedPurpose || record.rpID !== expectedRpID) {
    throw Object.assign(new Error('Challenge context mismatch'), { status: 403 });
  }

  const stored = challengeStore.get(record.nonce);
  if (!stored) {
    throw Object.assign(new Error('انتهت صلاحية التحدي أو تم استخدامه مسبقاً.'), { status: 409 });
  }
  // Single-use: consume immediately
  challengeStore.delete(record.nonce);
  return stored;
}

function createVerificationProof(data: Record<string, any>): string {
  const payloadB64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest('base64url');
  return `SV1.${payloadB64}.${sig}`;
}

// --- Firestore REST API Helpers (using caller's Firebase ID Token) ---
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

function toFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((v) => toFirestoreValue(v)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return new Date(val.timestampValue);
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v: any) => fromFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function parseFirestoreDoc(docJson: any): Record<string, any> & { id: string } {
  const nameParts = String(docJson.name || '').split('/');
  const id = nameParts[nameParts.length - 1] || '';
  const out: Record<string, any> = { id };
  for (const [k, v] of Object.entries(docJson.fields || {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out as Record<string, any> & { id: string };
}

async function firestoreGetDoc(collectionName: string, docId: string, idToken: string) {
  const resp = await fetch(`${FIRESTORE_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Firestore read failed (${resp.status}): ${errText}`);
  }
  return parseFirestoreDoc(await resp.json());
}

async function firestoreQueryEquals(
  collectionName: string,
  fieldPath: string,
  value: string,
  idToken: string
) {
  const resp = await fetch(`${FIRESTORE_BASE}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
      },
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Firestore query failed (${resp.status}): ${errText}`);
  }
  const rows = (await resp.json()) as any[];
  return rows.filter((r) => r.document).map((r) => parseFirestoreDoc(r.document));
}

async function firestoreCommitWrite(
  writes: any[],
  idToken: string
) {
  const resp = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw Object.assign(new Error(`Firestore write failed (${resp.status}): ${errText}`), {
      status: resp.status === 403 ? 403 : 500,
    });
  }
  return resp.json();
}

async function firestoreDeleteDoc(collectionName: string, docId: string, idToken: string) {
  const resp = await fetch(
    `${FIRESTORE_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    }
  );
  if (!resp.ok && resp.status !== 404) {
    const errText = await resp.text();
    throw new Error(`Firestore delete failed (${resp.status}): ${errText}`);
  }
}

function docResourceName(collectionName: string, docId: string): string {
  return `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${collectionName}/${docId}`;
}

function toFirestoreFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

// --- Haversine Distance ---
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function checkSyncedPasskeyDeviceMismatch(
  userDoc: Record<string, any>,
  credentialBackedUp: boolean,
  credentialDeviceType: string,
  deviceFingerprint?: string,
  hardwareSignature?: string
) {
  const isMultiOrSynced = credentialBackedUp || credentialDeviceType === 'multiDevice';
  const storedFp = userDoc.biometricDeviceFingerprint;
  const storedHw = userDoc.biometricHardwareSignature;

  const fpChanged = Boolean(storedFp && deviceFingerprint && storedFp !== deviceFingerprint);
  const hwChanged = Boolean(storedHw && hardwareSignature && storedHw !== hardwareSignature);

  // If credential is synced across devices AND both browser ID and hardware signature differ -> reject!
  if (isMultiOrSynced && fpChanged && hwChanged) {
    throw Object.assign(
      new Error('تم رفض التحقق: لا يمكن استخدام بصمة متزامنة (Passkey) من هاتف أو جهاز مختلف عن الجهاز المسجل.'),
      { status: 403, code: 'SYNCED_PASSKEY_BLOCKED' }
    );
  }

  return { fpChanged, hwChanged, isMultiOrSynced };
}

// --- Express Router ---
export function createBiometricAttendanceRouter(): Router {
  const router = express.Router();

  router.get('/server-time', (_req: Request, res: Response) => {
    res.json({ serverTimeMs: Date.now() });
  });

  // 1. Issue registration challenge
  router.post('/register-options', async (req: Request, res: Response) => {
    try {
      const { rpID, expectedOrigins } = getRequestHostAndOrigins(req);
      enforceSameSiteOrigin(req, expectedOrigins);

      const authUser = await verifyFirebaseBearerToken(req);
      const userDoc = await firestoreGetDoc('users', authUser.uid, authUser.idToken);

      if (userDoc?.biometricId) {
        return res.status(409).json({
          code: 'ALREADY_REGISTERED',
          error: 'هذا الحساب مرتبط بجهاز آخر بالفعل. يرجى طلب فك الارتباط من المشرف.',
        });
      }

      const displayName = String(userDoc?.name || req.body?.displayName || authUser.email || authUser.uid);
      const userName = String(authUser.email || userDoc?.email || authUser.uid);

      const options = await generateRegistrationOptions({
        rpName: 'Smart Employee System',
        rpID,
        userName,
        userID: new TextEncoder().encode(authUser.uid),
        userDisplayName: displayName,
        timeout: 60000,
        attestationType: 'none',
        supportedAlgorithmIDs: [-7, -257],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
          requireResidentKey: false,
        },
      });

      const nonce = crypto.randomBytes(16).toString('base64url');
      const record: ChallengeRecord = {
        nonce,
        challenge: options.challenge,
        uid: authUser.uid,
        purpose: 'register',
        rpID,
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
      };
      challengeStore.set(nonce, record);
      const challengeToken = signChallengeToken(record);

      return res.json({ options, challengeToken });
    } catch (err: any) {
      console.error('[Biometric register-options]', err);
      return res.status(err?.status || 500).json({ error: err?.message || 'Registration options failed' });
    }
  });

  // 2. Verify registration attestation & store public key
  router.post('/register-verify', async (req: Request, res: Response) => {
    try {
      const { rpID, expectedOrigins, expectedTopOrigins } = getRequestHostAndOrigins(req);
      enforceSameSiteOrigin(req, expectedOrigins);

      const authUser = await verifyFirebaseBearerToken(req);
      const { challengeToken, response, deviceFingerprint, hardwareSignature } = req.body || {};

      const challengeRec = consumeChallengeToken(challengeToken, authUser.uid, 'register', rpID);

      const existingUser = await firestoreGetDoc('users', authUser.uid, authUser.idToken);
      if (existingUser?.biometricId) {
        return res.status(409).json({
          code: 'ALREADY_REGISTERED',
          error: 'هذا الحساب مرتبط بجهاز آخر بالفعل.',
        });
      }

      const verification = await verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: challengeRec.challenge,
        expectedOrigin: expectedOrigins,
        expectedRPID: rpID,
        expectedTopOrigin: expectedTopOrigins,
        requireUserPresence: true,
        requireUserVerification: true,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return res.status(400).json({ error: 'فشل التحقق التشفيري من البصمة المسجلة.' });
      }

      const {
        credential,
        credentialDeviceType,
        credentialBackedUp,
        userVerified,
        aaguid,
      } = verification.registrationInfo;

      const biometricId = `WA_${credential.id}`;
      const biometricPublicKey = isoBase64URL.fromBuffer(credential.publicKey);
      const biometricSignCount = Number(credential.counter || 0);
      const biometricTransports = credential.transports?.length ? credential.transports : ['internal'];
      const biometricMeta = {
        deviceType: credentialDeviceType,
        backedUp: Boolean(credentialBackedUp),
        userVerified: Boolean(userVerified),
        aaguid: aaguid || '',
      };

      const updateObj: Record<string, any> = {
        biometricId,
        biometricPublicKey,
        biometricSignCount,
        biometricTransports,
        biometricDeviceFingerprint: deviceFingerprint || null,
        biometricHardwareSignature: hardwareSignature || null,
        biometricMeta,
      };

      const fieldPaths = [...Object.keys(updateObj), 'biometricRegisteredAt'];

      await firestoreCommitWrite(
        [
          {
            update: {
              name: docResourceName('users', authUser.uid),
              fields: toFirestoreFields(updateObj),
            },
            updateMask: { fieldPaths },
            updateTransforms: [
              { fieldPath: 'biometricRegisteredAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
        authUser.idToken
      );

      // Issue a 60-second single-use session proof so first-time registration doesn't require a 2nd prompt
      const regSessionNonce = crypto.randomBytes(16).toString('base64url');
      const regSessionRec: ChallengeRecord = {
        nonce: regSessionNonce,
        challenge: biometricId,
        uid: authUser.uid,
        purpose: 'reg_session',
        rpID,
        expiresAt: Date.now() + 60 * 1000,
      };
      challengeStore.set(regSessionNonce, regSessionRec);
      const registrationSessionToken = signChallengeToken(regSessionRec);

      return res.json({
        verified: true,
        biometricId,
        biometricMeta,
        registrationSessionToken,
      });
    } catch (err: any) {
      return res.status(err?.status || 400).json({
        error: err?.message || 'فشل تأكيد تسجيل البصمة.',
      });
    }
  });

  // 3. Issue authentication challenge for punch / live check
  router.post('/auth-options', async (req: Request, res: Response) => {
    try {
      const { rpID, expectedOrigins } = getRequestHostAndOrigins(req);
      enforceSameSiteOrigin(req, expectedOrigins);

      const authUser = await verifyFirebaseBearerToken(req);
      const purpose = req.body?.purpose === 'live_check' ? 'live_check' : 'auth';
      const userDoc = await firestoreGetDoc('users', authUser.uid, authUser.idToken);

      if (!userDoc?.biometricId) {
        return res.json({ needsRegistration: true });
      }

      if (!String(userDoc.biometricId).startsWith('WA_') || !userDoc.biometricPublicKey) {
        return res.status(409).json({
          code: 'RESET_REQUIRED',
          error: 'هذا الهاتف مسجل بالنظام القديم؛ يرجى طلب (فك ارتباط الجهاز) من المشرف مرة واحدة لتفعيل البصمة المشفرة الجديدة.',
        });
      }

      const rawCredId = String(userDoc.biometricId).substring(3);
      const transports = Array.isArray(userDoc.biometricTransports) && userDoc.biometricTransports.length > 0
        ? userDoc.biometricTransports
        : ['internal'];

      const options = await generateAuthenticationOptions({
        rpID,
        allowCredentials: [{ id: rawCredId, transports }],
        userVerification: 'required',
        timeout: 60000,
      });

      const nonce = crypto.randomBytes(16).toString('base64url');
      const record: ChallengeRecord = {
        nonce,
        challenge: options.challenge,
        uid: authUser.uid,
        purpose,
        rpID,
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
      };
      challengeStore.set(nonce, record);
      const challengeToken = signChallengeToken(record);

      return res.json({ needsRegistration: false, options, challengeToken });
    } catch (err: any) {
      console.error('[Biometric auth-options]', err);
      return res.status(err?.status || 500).json({ error: err?.message || 'Auth options failed' });
    }
  });

  // 4. Verify biometric + GPS + server time & write verified attendance log
  router.post('/punch-verify', async (req: Request, res: Response) => {
    try {
      const { rpID, expectedOrigins, expectedTopOrigins } = getRequestHostAndOrigins(req);
      enforceSameSiteOrigin(req, expectedOrigins);

      const authUser = await verifyFirebaseBearerToken(req);
      const serverTimeMs = Date.now();

      const {
        challengeToken,
        assertion,
        registrationSessionToken,
        deviceFingerprint,
        hardwareSignature,
        latitude,
        longitude,
        accuracy,
        isMocked,
        clientTimeMs,
        type,
        date,
        shiftIndex,
        userName,
        deviceInfo,
      } = req.body || {};

      if (type !== 'IN' && type !== 'OUT') {
        return res.status(400).json({ error: 'Invalid punch type' });
      }
      if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        return res.status(400).json({ error: 'Missing GPS coordinates' });
      }

      // Check active server-validated overrides for this user
      const overrides = await firestoreQueryEquals('attendance_overrides', 'userId', authUser.uid, authUser.idToken);
      const validOverride = overrides.find((ov) => {
        const exp = ov.validUntil instanceof Date ? ov.validUntil.getTime() : 0;
        return exp > serverTimeMs;
      });

      const hasValidLocationOverride = Boolean(validOverride);
      const allowBiometricBypass = Boolean(validOverride && validOverride.bypassBiometric === true);

      const userDoc = await firestoreGetDoc('users', authUser.uid, authUser.idToken);

      let deviceIdUsed = 'OVERRIDE_BYPASS';
      let biometricVerified = false;
      let biometricSynced = false;
      let biometricDeviceType = 'unknown';
      let biometricCounter: number | undefined;
      let userExtraWrite: any = null;

      if (!allowBiometricBypass) {
        if (!userDoc?.biometricId || !userDoc?.biometricPublicKey) {
          return res.status(409).json({
            code: userDoc?.biometricId ? 'RESET_REQUIRED' : 'REGISTRATION_REQUIRED',
            error: userDoc?.biometricId
              ? 'تحديث أمني: يرجى طلب إعادة ضبط البصمة من المشرف لتفعيل التشفير الجديد على جهازك.'
              : 'لم يتم تسجيل بصمة الجهاز بعد.',
          });
        }

        if (registrationSessionToken && !assertion) {
          const regSess = consumeChallengeToken(registrationSessionToken, authUser.uid, 'reg_session', rpID);
          if (regSess.challenge !== String(userDoc.biometricId)) {
            return res.status(403).json({ error: 'Biometric credential mismatch after registration.' });
          }
          deviceIdUsed = String(userDoc.biometricId);
          biometricVerified = true;
          biometricSynced = Boolean(userDoc.biometricMeta?.backedUp);
          biometricDeviceType = String(userDoc.biometricMeta?.deviceType || 'singleDevice');
          biometricCounter = Number(userDoc.biometricSignCount || 0);
        } else {
          const challengeRec = consumeChallengeToken(challengeToken, authUser.uid, 'auth', rpID);
          const rawCredId = String(userDoc.biometricId).substring(3);
          const transports = Array.isArray(userDoc.biometricTransports)
            ? userDoc.biometricTransports
            : ['internal'];

          const verification = await verifyAuthenticationResponse({
            response: assertion as AuthenticationResponseJSON,
            expectedChallenge: challengeRec.challenge,
            expectedOrigin: expectedOrigins,
            expectedRPID: rpID,
            expectedTopOrigin: expectedTopOrigins,
            requireUserVerification: true,
            credential: {
              id: rawCredId,
              publicKey: isoBase64URL.toBuffer(String(userDoc.biometricPublicKey)),
              counter: Number(userDoc.biometricSignCount || 0),
              transports,
            },
          });

          if (!verification.verified) {
            return res.status(401).json({ error: 'فشل التحقق التشفيري من البصمة.' });
          }

          const { newCounter, credentialBackedUp, credentialDeviceType, userVerified } =
            verification.authenticationInfo;

          checkSyncedPasskeyDeviceMismatch(
            userDoc,
            Boolean(credentialBackedUp),
            credentialDeviceType,
            deviceFingerprint,
            hardwareSignature
          );

          deviceIdUsed = String(userDoc.biometricId);
          biometricVerified = true;
          biometricSynced = Boolean(credentialBackedUp);
          biometricDeviceType = credentialDeviceType;
          biometricCounter = Number(newCounter);

          const userPatchFields: Record<string, any> = {
            biometricSignCount: biometricCounter,
            biometricMeta: {
              ...(userDoc.biometricMeta || {}),
              deviceType: credentialDeviceType,
              backedUp: Boolean(credentialBackedUp),
              userVerified: Boolean(userVerified),
            },
          };
          if (!userDoc.biometricDeviceFingerprint && deviceFingerprint) {
            userPatchFields.biometricDeviceFingerprint = deviceFingerprint;
          }
          if (!userDoc.biometricHardwareSignature && hardwareSignature) {
            userPatchFields.biometricHardwareSignature = hardwareSignature;
          }

          userExtraWrite = {
            update: {
              name: docResourceName('users', authUser.uid),
              fields: toFirestoreFields(userPatchFields),
            },
            updateMask: { fieldPaths: [...Object.keys(userPatchFields), 'biometricLastVerifiedAt'] },
            updateTransforms: [
              { fieldPath: 'biometricLastVerifiedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          };
        }
      }

      // Authoritative Server GPS & Time Validation
      const distKm = haversineKm(latitude, longitude, HOSPITAL_LAT, HOSPITAL_LNG);
      if (!hasValidLocationOverride) {
        if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > MAX_ALLOWED_GPS_ACCURACY_M) {
          return res.status(400).json({
            code: 'LOW_GPS_ACCURACY',
            error: `دقة تحديد الموقع ضعيفة (${Math.round(accuracy)}م). يرجى تحديث الموقع والمحاولة مجدداً.`,
          });
        }
        if (distKm > ALLOWED_RADIUS_KM) {
          return res.status(403).json({
            code: 'OUT_OF_RANGE',
            distanceMeters: Math.round(distKm * 1000),
            error: `أنت خارج نطاق المستشفى (${Math.round(distKm * 1000)}m).`,
          });
        }
      }

      const clientMs = typeof clientTimeMs === 'number' ? clientTimeMs : serverTimeMs;
      const timeDiffMinutes = Math.abs(clientMs - serverTimeMs) / (1000 * 60);

      let isSuspicious = false;
      let violationType = '';
      if (timeDiffMinutes > 5) {
        isSuspicious = true;
        violationType = 'MANUAL_TIME_CHANGE';
      }
      if (isMocked === true) {
        isSuspicious = true;
        violationType = violationType ? `${violationType},MOCK_LOCATION_DETECTED` : 'MOCK_LOCATION_DETECTED';
      }

      const logId = crypto.randomBytes(12).toString('hex');
      const serverVerificationProof = createVerificationProof({
        logId,
        uid: authUser.uid,
        type,
        serverTimeMs,
        biometricVerified,
        distKm: Number(distKm.toFixed(5)),
      });

      const logFields: Record<string, any> = {
        userId: authUser.uid,
        userName: String(userName || userDoc?.name || authUser.email || 'User'),
        type,
        date: String(date || new Date(serverTimeMs).toISOString().slice(0, 10)),
        clientTimestamp: new Date(clientMs),
        locationLat: latitude,
        locationLng: longitude,
        distanceKm: distKm,
        accuracy: typeof accuracy === 'number' ? accuracy : null,
        deviceInfo: String(deviceInfo || ''),
        deviceId: deviceIdUsed,
        deviceFingerprint: deviceFingerprint || null,
        status: isSuspicious ? 'flagged' : 'verified',
        shiftIndex: Number(shiftIndex || 1),
        isSuspicious,
        violationType,
        biometricVerified,
        biometricSynced,
        biometricDeviceType,
        ...(biometricCounter !== undefined ? { biometricCounter } : {}),
        serverVerified: true,
        serverVerificationProof,
      };

      const writes: any[] = [
        {
          update: {
            name: docResourceName('attendance_logs', logId),
            fields: toFirestoreFields(logFields),
          },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'timestamp', setToServerValue: 'REQUEST_TIME' }],
        },
      ];

      if (userExtraWrite) {
        writes.push(userExtraWrite);
      }

      await firestoreCommitWrite(writes, authUser.idToken);

      // Consume valid override (single use)
      if (validOverride?.id) {
        await firestoreDeleteDoc('attendance_overrides', validOverride.id, authUser.idToken).catch(() => {});
      }

      return res.json({
        verified: true,
        logId,
        serverTimeMs,
        distKm,
        isSuspicious,
        violationType,
        overrideConsumed: Boolean(validOverride?.id),
      });
    } catch (err: any) {
      return res.status(err?.status || 400).json({
        code: err?.code,
        error: err?.message || 'فشل التحقق من الحضور.',
      });
    }
  });

  // 5. Verify Supervisor Live Location Check with Biometric Auth
  router.post('/live-check-verify', async (req: Request, res: Response) => {
    try {
      const { rpID, expectedOrigins, expectedTopOrigins } = getRequestHostAndOrigins(req);
      enforceSameSiteOrigin(req, expectedOrigins);

      const authUser = await verifyFirebaseBearerToken(req);
      const {
        checkId,
        challengeToken,
        assertion,
        registrationSessionToken,
        deviceFingerprint,
        hardwareSignature,
        latitude,
        longitude,
        accuracy,
        isMocked,
        userName,
      } = req.body || {};

      if (!checkId || typeof latitude !== 'number' || typeof longitude !== 'number') {
        return res.status(400).json({ error: 'Missing live check payload' });
      }

      const checkDoc = await firestoreGetDoc('location_checks', String(checkId), authUser.idToken);
      if (!checkDoc || checkDoc.targetUserId !== authUser.uid || checkDoc.status !== 'pending') {
        return res.status(404).json({ error: 'طلب التحقق غير صالح أو مكتمل بالفعل.' });
      }

      const userDoc = await firestoreGetDoc('users', authUser.uid, authUser.idToken);
      if (!userDoc?.biometricId || !userDoc?.biometricPublicKey) {
        return res.status(409).json({
          code: userDoc?.biometricId ? 'RESET_REQUIRED' : 'REGISTRATION_REQUIRED',
          error: userDoc?.biometricId
            ? 'تحديث أمني: يرجى طلب إعادة ضبط البصمة من المشرف لتفعيل التشفير الجديد.'
            : 'يجب تسجيل بصمة الجهاز أولاً قبل تأكيد الموقع المباشر.',
        });
      }

      let newCounterVal = Number(userDoc.biometricSignCount || 0);
      if (registrationSessionToken && !assertion) {
        const regSess = consumeChallengeToken(registrationSessionToken, authUser.uid, 'reg_session', rpID);
        if (regSess.challenge !== String(userDoc.biometricId)) {
          return res.status(403).json({ error: 'Biometric credential mismatch after registration.' });
        }
      } else {
        const challengeRec = consumeChallengeToken(challengeToken, authUser.uid, 'live_check', rpID);
        const rawCredId = String(userDoc.biometricId).substring(3);
        const transports = Array.isArray(userDoc.biometricTransports)
          ? userDoc.biometricTransports
          : ['internal'];

        const verification = await verifyAuthenticationResponse({
          response: assertion as AuthenticationResponseJSON,
          expectedChallenge: challengeRec.challenge,
          expectedOrigin: expectedOrigins,
          expectedRPID: rpID,
          expectedTopOrigin: expectedTopOrigins,
          requireUserVerification: true,
          credential: {
            id: rawCredId,
            publicKey: isoBase64URL.toBuffer(String(userDoc.biometricPublicKey)),
            counter: Number(userDoc.biometricSignCount || 0),
            transports,
          },
        });

        if (!verification.verified) {
          return res.status(401).json({ error: 'فشل التحقق التشفيري من البصمة.' });
        }

        checkSyncedPasskeyDeviceMismatch(
          userDoc,
          Boolean(verification.authenticationInfo.credentialBackedUp),
          verification.authenticationInfo.credentialDeviceType,
          deviceFingerprint,
          hardwareSignature
        );
        newCounterVal = Number(verification.authenticationInfo.newCounter);
      }

      const checkUpdateFields: Record<string, any> = {
        status: 'completed',
        userName: String(userName || userDoc.name || 'User'),
        locationLat: latitude,
        locationLng: longitude,
        accuracy: typeof accuracy === 'number' ? accuracy : null,
        deviceId: String(userDoc.biometricId),
        deviceFingerprint: deviceFingerprint || null,
        biometricVerified: true,
        serverVerified: true,
        isSuspicious: Boolean(isMocked),
      };

      const userPatchFields: Record<string, any> = {
        biometricSignCount: newCounterVal,
      };

      await firestoreCommitWrite(
        [
          {
            update: {
              name: docResourceName('location_checks', String(checkId)),
              fields: toFirestoreFields(checkUpdateFields),
            },
            updateMask: { fieldPaths: [...Object.keys(checkUpdateFields), 'completedAt'] },
            updateTransforms: [{ fieldPath: 'completedAt', setToServerValue: 'REQUEST_TIME' }],
          },
          {
            update: {
              name: docResourceName('users', authUser.uid),
              fields: toFirestoreFields(userPatchFields),
            },
            updateMask: { fieldPaths: ['biometricSignCount', 'biometricLastVerifiedAt'] },
            updateTransforms: [
              { fieldPath: 'biometricLastVerifiedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
        authUser.idToken
      );

      return res.json({ verified: true, serverTimeMs: Date.now() });
    } catch (err: any) {
      return res.status(err?.status || 400).json({
        code: err?.code,
        error: err?.message || 'فشل تأكيد الموقع المباشر.',
      });
    }
  });

  return router;
}
