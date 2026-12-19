import express from 'express';
import type { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createBiometricAttendanceRouter } from './server/biometricAuth.ts';
import { createEmailRouter } from './server/emailService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

try {
  (process as any).loadEnvFile?.(path.join(__dirname, '.env.local'));
} catch {}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FIREBASE_PROJECT_ID =
  (process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || 'radiology-schedule-1ffba').trim();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public verification keys.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + maxAgeMs };
  return certs;
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email?: string }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed token');

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm');
  }

  let certs = await getFirebasePublicCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getFirebasePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) throw new Error('Unknown signing key');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const isValidSig = verifier.verify(cert, base64UrlDecode(sigB64));
  if (!isValidSig) throw new Error('Invalid token signature');

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) throw new Error('Token audience mismatch');
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued in the future');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject');
  }

  return { uid: payload.sub, email: payload.email };
}

async function verifyAdminRoleInFirestore(uid: string, idToken: string): Promise<boolean> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!resp.ok) return false;
  const docData: any = await resp.json();
  const role = String(docData?.fields?.role?.stringValue || '').toLowerCase();
  return role === 'admin';
}

interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
  project_id?: string;
}

function loadServiceAccountCredentials(): ServiceAccountCreds | null {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      (process as any).loadEnvFile?.(path.join(__dirname, '.env.local'));
    } catch {}
  }

  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (raw) {
    try {
      const jsonStr = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(jsonStr);
      if (parsed?.client_email && parsed?.private_key) return parsed;
    } catch {
      return null;
    }
  }

  const candidatePaths = [
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim(),
    path.join(__dirname, '.firebase-service-account.local.json'),
    path.join(__dirname, 'firebase-service-account.local.json'),
  ].filter(Boolean);

  for (const credPath of candidatePaths) {
    if (fs.existsSync(credPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(credPath, 'utf8'));
        if (parsed?.client_email && parsed?.private_key) return parsed;
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function getGoogleAdminAccessToken(sa: ServiceAccountCreds): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/identitytoolkit',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${header}.${claim}.${signature}`;

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  const tokenJson: any = await tokenResp.json();
  if (!tokenResp.ok || !tokenJson?.access_token) {
    throw new Error(tokenJson?.error_description || 'Failed to obtain service account access token.');
  }
  return tokenJson.access_token;
}

async function startServer() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // Block direct HTTP access to local env or credential files
  app.use((req: Request, res: Response, next) => {
    const reqPath = (req.path || '').toLowerCase();
    if (
      reqPath.includes('.env') ||
      reqPath.includes('service-account') ||
      reqPath.includes('firebase-adminsdk')
    ) {
      return res.status(404).end();
    }
    return next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/public/report-stream', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl || rawUrl.length > 2048) {
        return res.status(400).json({ error: 'Invalid report URL.' });
      }

      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return res.status(400).json({ error: 'Malformed URL.' });
      }

      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        return res.status(403).json({ error: 'Protocol not allowed.' });
      }

      const host = parsed.hostname.toLowerCase();
      const isAllowedHost =
        host === 'firebasestorage.googleapis.com' ||
        host === 'storage.googleapis.com' ||
        host.endsWith('.firebasestorage.app') ||
        host.endsWith('.appspot.com') ||
        host.endsWith('.supabase.co');

      if (!isAllowedHost) {
        return res.status(403).json({ error: 'Host not permitted for report streaming.' });
      }

      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok) {
        return res.status(upstream.status >= 400 ? upstream.status : 502).json({
          error: 'Unable to retrieve report document.',
        });
      }

      const contentType = (upstream.headers.get('content-type') || 'application/pdf').split(';')[0].trim().toLowerCase();
      const isAllowedMime =
        contentType === 'application/pdf' ||
        contentType === 'application/octet-stream' ||
        contentType.startsWith('image/');

      if (!isAllowedMime) {
        return res.status(415).json({ error: 'Unsupported document type.' });
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > 25 * 1024 * 1024) {
        return res.status(413).json({ error: 'Report exceeds maximum view size.' });
      }

      res.setHeader('Content-Type', contentType === 'application/octet-stream' ? 'application/pdf' : contentType);
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return res.send(Buffer.from(arrayBuffer));
    } catch (err: any) {
      return res.status(502).json({ error: err?.message || 'Report stream unavailable.' });
    }
  });

  app.use('/api/attendance', createBiometricAttendanceRouter());
  app.use(
    '/api/email',
    createEmailRouter({
      verifyFirebaseIdToken,
      firebaseProjectId: FIREBASE_PROJECT_ID,
    })
  );

  app.post('/api/admin/set-passwords', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ ok: false, error: 'Missing Authorization Bearer token.' });
      }
      const idToken = authHeader.slice(7).trim();
      if (!idToken) {
        return res.status(401).json({ ok: false, error: 'Empty Bearer token.' });
      }

      const caller = await verifyFirebaseIdToken(idToken);
      const isAdmin = await verifyAdminRoleInFirestore(caller.uid, idToken);
      if (!isAdmin) {
        return res.status(403).json({ ok: false, error: 'Only Admin accounts can reset staff passwords.' });
      }

      const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
      if (updates.length === 0 || updates.length > 200) {
        return res.status(400).json({ ok: false, error: 'Provide between 1 and 200 password update items.' });
      }

      for (const item of updates) {
        if (
          !item ||
          typeof item.uid !== 'string' ||
          !item.uid.trim() ||
          typeof item.newPassword !== 'string' ||
          item.newPassword.length < 6 ||
          item.newPassword.length > 128
        ) {
          return res.status(400).json({
            ok: false,
            error: 'Each update requires a valid uid and a password of 6–128 characters.',
          });
        }
      }

      const sa = loadServiceAccountCredentials();
      if (!sa) {
        return res.status(501).json({
          ok: false,
          code: 'SERVICE_ACCOUNT_MISSING',
          error:
            'Direct server-side password update requires FIREBASE_SERVICE_ACCOUNT_JSON to be configured on the server. Use official password reset email links instead.',
        });
      }

      const accessToken = await getGoogleAdminAccessToken(sa);
      const targetProjectId = sa.project_id || FIREBASE_PROJECT_ID;
      const endpoint = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
        targetProjectId
      )}/accounts:update`;

      const results: Array<{ uid: string; ok: boolean; error?: string }> = [];
      for (const item of updates) {
        try {
          const updateResp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              localId: item.uid.trim(),
              password: item.newPassword,
            }),
          });
          if (updateResp.ok) {
            results.push({ uid: item.uid.trim(), ok: true });
          } else {
            const errJson: any = await updateResp.json().catch(() => ({}));
            results.push({
              uid: item.uid.trim(),
              ok: false,
              error: errJson?.error?.message || `HTTP ${updateResp.status}`,
            });
          }
        } catch (err: any) {
          results.push({ uid: item.uid.trim(), ok: false, error: err?.message || 'Update failed' });
        }
      }

      return res.json({ ok: true, results });
    } catch (err: any) {
      return res.status(401).json({
        ok: false,
        error: err?.message || 'Authentication failed.',
      });
    }
  });

  app.post('/api/admin/update-emails', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ ok: false, error: 'Missing Authorization Bearer token.' });
      }
      const idToken = authHeader.slice(7).trim();
      if (!idToken) {
        return res.status(401).json({ ok: false, error: 'Empty Bearer token.' });
      }

      const caller = await verifyFirebaseIdToken(idToken);
      const isAdmin = await verifyAdminRoleInFirestore(caller.uid, idToken);
      if (!isAdmin) {
        return res.status(403).json({ ok: false, error: 'Only Admin accounts can update staff emails.' });
      }

      const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
      if (updates.length === 0 || updates.length > 200) {
        return res.status(400).json({ ok: false, error: 'Provide between 1 and 200 email update items.' });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const normalizedUpdates: Array<{ uid: string; newEmail: string }> = [];
      for (const item of updates) {
        const uid = typeof item?.uid === 'string' ? item.uid.trim() : '';
        const newEmail = typeof item?.newEmail === 'string' ? item.newEmail.trim().toLowerCase() : '';
        if (!uid || !newEmail || newEmail.length > 254 || !emailRegex.test(newEmail)) {
          return res.status(400).json({
            ok: false,
            error: `Invalid uid or email format: ${newEmail || '(empty)'}`,
          });
        }
        normalizedUpdates.push({ uid, newEmail });
      }

      const sa = loadServiceAccountCredentials();
      if (!sa) {
        return res.status(501).json({
          ok: false,
          code: 'SERVICE_ACCOUNT_MISSING',
          error:
            'Syncing login email in Firebase Auth requires FIREBASE_SERVICE_ACCOUNT_JSON to be configured on the server.',
        });
      }

      const accessToken = await getGoogleAdminAccessToken(sa);
      const targetProjectId = sa.project_id || FIREBASE_PROJECT_ID;
      const endpoint = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
        targetProjectId
      )}/accounts:update`;

      const results: Array<{ uid: string; newEmail: string; ok: boolean; error?: string }> = [];
      for (const item of normalizedUpdates) {
        try {
          const updateResp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              localId: item.uid,
              email: item.newEmail,
              emailVerified: false,
            }),
          });
          if (updateResp.ok) {
            results.push({ uid: item.uid, newEmail: item.newEmail, ok: true });
          } else {
            const errJson: any = await updateResp.json().catch(() => ({}));
            results.push({
              uid: item.uid,
              newEmail: item.newEmail,
              ok: false,
              error: errJson?.error?.message || `HTTP ${updateResp.status}`,
            });
          }
        } catch (err: any) {
          results.push({
            uid: item.uid,
            newEmail: item.newEmail,
            ok: false,
            error: err?.message || 'Update failed',
          });
        }
      }

      return res.json({ ok: true, results });
    } catch (err: any) {
      return res.status(401).json({
        ok: false,
        error: err?.message || 'Authentication failed.',
      });
    }
  });

  app.post('/api/ai/generate', async (req: Request, res: Response) => {
    try {
      const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      if (!apiKey) {
        return res.status(500).json({
          error: 'Missing GEMINI_API_KEY environment variable on server.',
        });
      }

      const { model, contents, config } = req.body || {};
      if (!contents) {
        return res.status(400).json({ error: 'Missing contents in request body.' });
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: model || 'gemini-2.5-flash',
        contents,
        ...(config ? { config } : {}),
      });

      return res.json({ text: response.text || '' });
    } catch (err: any) {
      console.error('Gemini API proxy error:', err);
      const status = typeof err?.status === 'number' ? err.status : 500;
      return res.status(status).json({
        error: err?.message || 'Failed to generate AI response.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
