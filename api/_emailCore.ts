import crypto from 'node:crypto';
import { createTransport } from 'nodemailer';
import type { SendMailOptions } from 'nodemailer';

export type EmailCategory =
  | 'schedule'
  | 'swap'
  | 'leave'
  | 'certificate'
  | 'action'
  | 'announcement'
  | 'general';

export type EmailAction = 'status' | 'test' | 'send';

export interface EmailRouterDeps {
  verifyFirebaseIdToken: (idToken: string) => Promise<{ uid: string; email?: string }>;
  firebaseProjectId: string;
}

interface FirestoreUserInfo {
  role: string;
  name: string;
  email: string;
  departmentId: string;
}

export const FIREBASE_PROJECT_ID = (
  process.env.VITE_FIREBASE_PROJECT_ID ||
  process.env.FIREBASE_PROJECT_ID ||
  'radiology-schedule-1ffba'
).trim();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function base64UrlDecode(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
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

export async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email?: string }> {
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

const EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

function isValidEmailSyntax(email: string): boolean {
  if (!email || email.length > 254) return false;
  if (!EMAIL_REGEX.test(email)) return false;
  const atIndex = email.indexOf('@');
  if (atIndex <= 0) return false;
  const local = email.slice(0, atIndex);
  const tld = email.slice(email.lastIndexOf('.') + 1);
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!tld || tld.length < 2) return false;
  return true;
}
const VALID_CATEGORIES = new Set<EmailCategory>([
  'schedule',
  'swap',
  'leave',
  'certificate',
  'action',
  'announcement',
  'general',
]);
const PRIVILEGED_ROLES = new Set(['admin', 'supervisor', 'manager']);

// Simple in-memory per-user rate limit (20 email API calls / minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(uid);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(uid, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (existing.count >= 20) return false;
  existing.count += 1;
  return true;
}

function stripHeaderBreaks(val: string, maxLen = 200): string {
  return String(val || '')
    .replace(/[\r\n\0]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${parts[1]}`;
}

function getSmtpConfig() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const fromName = stripHeaderBreaks(
    process.env.SMTP_FROM_NAME || 'نظام جدول قسم الأشعة - مستشفى الجدعاني',
    120
  );
  const configured = Boolean(user && pass && isValidEmailSyntax(user));
  return { user, pass, host, port, fromName, configured };
}

function buildSafeActionUrl(rawPath: string | undefined, req: any): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;

  const envBase = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const reqProto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'https')
    .split(',')[0]
    .trim();
  const reqHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
    .split(',')[0]
    .trim();
  const base = envBase || (reqHost ? `${reqProto === 'http' ? 'http' : 'https'}://${reqHost}` : '');

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (!base) return null;
    try {
      const u = new URL(`${base}${trimmed}`);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      return u.toString();
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchCallerProfile(
  uid: string,
  idToken: string,
  firebaseProjectId: string
): Promise<FirestoreUserInfo> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseProjectId
  )}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return { role: 'user', name: '', email: '', departmentId: '' };
    }
    const data: any = await resp.json();
    const f = data?.fields || {};
    return {
      role: String(f?.role?.stringValue || 'user').toLowerCase().trim(),
      name: String(f?.name?.stringValue || '').trim(),
      email: String(f?.email?.stringValue || '').trim().toLowerCase(),
      departmentId: String(f?.departmentId?.stringValue || '').trim(),
    };
  } catch {
    return { role: 'user', name: '', email: '', departmentId: '' };
  }
}

function getCategoryMeta(category: EmailCategory): { labelAr: string; accent: string; softBg: string } {
  switch (category) {
    case 'schedule':
      return { labelAr: 'الجدول الشهري', accent: '#1d4ed8', softBg: '#eff6ff' };
    case 'swap':
      return { labelAr: 'طلب تبديل وردية', accent: '#4f46e5', softBg: '#eef2ff' };
    case 'leave':
      return { labelAr: 'طلب إجازة / تغطية', accent: '#e11d48', softBg: '#fff1f2' };
    case 'certificate':
      return { labelAr: 'شهادة تقدير وتميز', accent: '#b45309', softBg: '#fffbeb' };
    case 'action':
      return { labelAr: 'إجراء / إشعار إداري', accent: '#0f172a', softBg: '#f1f5f9' };
    case 'announcement':
      return { labelAr: 'تعميم وإعلان للقسم', accent: '#047857', softBg: '#ecfdf5' };
    default:
      return { labelAr: 'إشعار النظام', accent: '#1e3a8a', softBg: '#f8fafc' };
  }
}

export interface EmailTableSection {
  title: string;
  accent?: string;
  headers: string[];
  rows: string[][];
}

function buildBrandedEmailHtml(params: {
  category: EmailCategory;
  title: string;
  bodyText: string;
  senderName: string;
  replyToEmail?: string;
  details?: Array<{ label: string; value: string }>;
  tables?: EmailTableSection[];
  actionUrl?: string | null;
  actionLabel?: string;
}): string {
  const { category, title, bodyText, senderName, replyToEmail, details = [], tables = [], actionUrl, actionLabel } = params;
  const meta = getCategoryMeta(category);

  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(bodyText).replace(/\n/g, '<br/>');
  const safeSender = escapeHtml(senderName);
  const safeActionLabel = escapeHtml(actionLabel || 'فتح في البرنامج');

  const detailsRows = details
    .filter(d => d && d.label && d.value)
    .slice(0, 10)
    .map(
      d => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#475569;font-size:13px;width:36%;background:#f8fafc;">
          ${escapeHtml(d.label)}
        </td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;font-size:13px;">
          ${escapeHtml(d.value)}
        </td>
      </tr>`
    )
    .join('');

  const detailsTable = detailsRows
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;margin:18px 0;">${detailsRows}</table>`
    : '';

  const tablesHtml = tables
    .filter(tbl => tbl && tbl.title && Array.isArray(tbl.headers) && tbl.headers.length > 0 && Array.isArray(tbl.rows) && tbl.rows.length > 0)
    .slice(0, 6)
    .map(tbl => {
      const accent = /^#[0-9a-fA-F]{6}$/.test(String(tbl.accent || '')) ? String(tbl.accent) : meta.accent;
      const softHeaderBg =
        accent.toLowerCase() === '#b45309'
          ? '#fffbeb'
          : accent.toLowerCase() === '#047857' || accent.toLowerCase() === '#0f766e'
          ? '#ecfdf5'
          : accent.toLowerCase() === '#7c3aed'
          ? '#f5f3ff'
          : accent.toLowerCase() === '#4338ca'
          ? '#eef2ff'
          : '#eff6ff';
      const safeHeaders = tbl.headers.slice(0, 6);
      const headerCells = safeHeaders
        .map(
          h =>
            `<th style="padding:10px 12px;text-align:right;font-size:12px;font-weight:800;color:#ffffff;background:${accent};border-bottom:1px solid ${accent};white-space:nowrap;">${escapeHtml(h)}</th>`
        )
        .join('');
      const bodyRows = tbl.rows
        .slice(0, 60)
        .map((row, rIdx) => {
          const bg = rIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
          const cells = safeHeaders
            .map((_, cIdx) => {
              const val = String((Array.isArray(row) ? row[cIdx] : '') ?? '').trim() || '—';
              const isTimeCol = cIdx === 1 || (val.includes(':') && /\d{1,2}:\d{2}/.test(val));
              const isDateCol = /^\d{4}-\d{2}-\d{2}/.test(val);
              const dirAttr = isTimeCol || isDateCol ? ' dir="ltr"' : '';
              return `<td${dirAttr} style="padding:11px 12px;text-align:right;font-size:13px;font-weight:${cIdx === 0 ? '800' : isTimeCol ? '700' : '600'};color:${cIdx === 0 ? '#0f172a' : isTimeCol ? accent : '#334155'};background:${bg};border-bottom:1px solid #e2e8f0;line-height:1.5;">${escapeHtml(val)}</td>`;
            })
            .join('');
          return `<tr>${cells}</tr>`;
        })
        .join('');
      return `
        <div style="margin:22px 0;border:1px solid #cbd5e1;border-radius:14px;overflow:hidden;background:#ffffff;">
          <div style="padding:11px 14px;background:${softHeaderBg};border-bottom:2px solid ${accent};font-size:14px;font-weight:900;color:${accent};">
            ${escapeHtml(tbl.title)}
          </div>
          <table role="presentation" style="width:100%;border-collapse:collapse;">
            <thead><tr>${headerCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  const buttonHtml = actionUrl
    ? `<div style="margin:24px 0 8px;text-align:center;">
         <a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:${meta.accent};color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:12px 28px;border-radius:10px;">
           ${safeActionLabel}
         </a>
       </div>`
    : '';

  const replyNote = replyToEmail
    ? `<p style="margin:14px 0 0;font-size:12px;color:#64748b;">
         يمكنك الضغط على «رد / Reply» مباشرة للتواصل مع <strong>${safeSender}</strong> (${escapeHtml(replyToEmail)}).
       </p>`
    : '';

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#0f172a;direction:rtl;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="height:5px;background:${meta.accent};"></div>
    <div style="padding:20px 24px;border-bottom:1px solid #e2e8f0;background:${meta.softBg};">
      <div style="display:inline-block;background:${meta.accent};color:#ffffff;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;margin-bottom:8px;">
        ${escapeHtml(meta.labelAr)}
      </div>
      <h1 style="margin:4px 0 0;font-size:19px;font-weight:900;color:#0f172a;line-height:1.4;">
        ${safeTitle}
      </h1>
      <p style="margin:6px 0 0;font-size:12px;color:#475569;font-weight:600;">
        مستشفى الجدعاني — قسم الأشعة والتصوير الطبي · مرسل من: ${safeSender}
      </p>
    </div>
    <div style="padding:22px 24px;font-size:14px;line-height:1.75;color:#1e293b;">
      <p style="margin:0;">${safeBody}</p>
      ${detailsTable}
      ${tablesHtml}
      ${buttonHtml}
      ${replyNote}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:11px;color:#64748b;line-height:1.6;">
      تم إرسال هذا الإشعار تلقائياً بناءً على طلب المستخدم عبر نظام جدول قسم الأشعة.
    </div>
  </div>
</body>
</html>`;
}

function createSmtpTransporter(cfg: ReturnType<typeof getSmtpConfig>) {
  return createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function isLikelyFakeEmail(email: string): boolean {
  const low = email.toLowerCase().trim();
  if (!isValidEmailSyntax(low)) return true;
  if (
    low.endsWith('.local') ||
    low.endsWith('.test') ||
    low.endsWith('@example.com') ||
    low.endsWith('@fake.com') ||
    low.endsWith('@temp.com')
  ) {
    return true;
  }
  return false;
}

async function readJsonBody(req: any): Promise<Record<string, any>> {
  if (!req) return {};
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    }
    return typeof req.body === 'object' ? req.body : {};
  }
  if (req.method === 'POST' && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function sendJson(res: any, statusCode: number, payload: Record<string, any>) {
  if (typeof res?.status === 'function' && typeof res?.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export async function handleEmailAction(
  action: EmailAction,
  req: any,
  res: any,
  deps?: Partial<EmailRouterDeps>
) {
  try {
    const verifyFn = deps?.verifyFirebaseIdToken || verifyFirebaseIdToken;
    const projectId = deps?.firebaseProjectId || FIREBASE_PROJECT_ID;

    const authHeader = String(req?.headers?.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      return sendJson(res, 401, { ok: false, error: 'Missing Authorization Bearer token.' });
    }
    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      return sendJson(res, 401, { ok: false, error: 'Empty Bearer token.' });
    }

    let auth: { tokenInfo: { uid: string; email?: string }; profile: FirestoreUserInfo };
    try {
      const tokenInfo = await verifyFn(idToken);
      const profile = await fetchCallerProfile(tokenInfo.uid, idToken, projectId);
      auth = { tokenInfo, profile };
    } catch (err: any) {
      return sendJson(res, 401, { ok: false, error: err?.message || 'Authentication failed.' });
    }

    if (action === 'status') {
      const cfg = getSmtpConfig();
      const isPrivileged = PRIVILEGED_ROLES.has(auth.profile.role);
      return sendJson(res, 200, {
        ok: true,
        configured: cfg.configured,
        isPrivileged,
        ...(cfg.configured && isPrivileged ? { fromHint: maskEmail(cfg.user) } : {}),
      });
    }

    const body = await readJsonBody(req);

    if (action === 'test') {
      if (!PRIVILEGED_ROLES.has(auth.profile.role)) {
        return sendJson(res, 403, {
          ok: false,
          error: 'Only Admin, Supervisor, or Manager accounts can send test emails.',
        });
      }

      if (!checkRateLimit(auth.tokenInfo.uid)) {
        return sendJson(res, 429, { ok: false, error: 'Too many requests. Please wait a minute.' });
      }

      const cfg = getSmtpConfig();
      if (!cfg.configured) {
        return sendJson(res, 501, {
          ok: false,
          code: 'SMTP_NOT_CONFIGURED',
          error: 'SMTP_USER and SMTP_PASS are not configured on the server yet.',
        });
      }

      const requestedTo =
        typeof body?.to === 'string' ? stripHeaderBreaks(body.to, 254).toLowerCase() : '';
      const recipient = requestedTo || (auth.profile.email || auth.tokenInfo.email || '').toLowerCase();

      if (!recipient || isLikelyFakeEmail(recipient)) {
        return sendJson(res, 400, { ok: false, error: 'Please provide a valid email address for testing.' });
      }

      try {
        const transporter = createSmtpTransporter(cfg);
        const html = buildBrandedEmailHtml({
          category: 'general',
          title: 'رسالة اختبار لنظام البريد الإلكتروني',
          bodyText:
            'تم ربط حساب Gmail بنجاح مع نظام جدول قسم الأشعة. يمكنك الآن استخدام خيار «إرسال بالإيميل أيضاً» عند نشر الجداول أو إرسال الطلبات والشهادات والتعاميم.',
          senderName: auth.profile.name || 'إدارة النظام',
          details: [
            { label: 'المرسل', value: maskEmail(cfg.user) },
            { label: 'وقت الاختبار', value: new Date().toLocaleString('ar-EG') },
          ],
          actionUrl: buildSafeActionUrl('/user/dashboard', req),
          actionLabel: 'العودة إلى النظام',
        });

        await transporter.sendMail({
          from: `"${cfg.fromName.replace(/["<>]/g, '')}" <${cfg.user}>`,
          to: recipient,
          subject: 'اختبار نجاح إرسال البريد — نظام جدول قسم الأشعة',
          text: 'تم ربط البريد الإلكتروني بنجاح مع نظام جدول قسم الأشعة.',
          html,
        });

        return sendJson(res, 200, { ok: true, sentTo: recipient });
      } catch (err: any) {
        return sendJson(res, 502, {
          ok: false,
          error: err?.message || 'Failed to send test email via SMTP.',
        });
      }
    }

    // action === 'send'
    if (!checkRateLimit(auth.tokenInfo.uid)) {
      return sendJson(res, 429, { ok: false, error: 'Too many email requests. Please wait a minute.' });
    }

    const cfg = getSmtpConfig();
    if (!cfg.configured) {
      return sendJson(res, 501, {
        ok: false,
        code: 'SMTP_NOT_CONFIGURED',
        error: 'Gmail SMTP credentials (SMTP_USER / SMTP_PASS) are not configured on the server yet.',
      });
    }

    const rawCategory = String(body?.category || 'general').toLowerCase().trim() as EmailCategory;
    const category: EmailCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'general';
    const isPrivileged = PRIVILEGED_ROLES.has(auth.profile.role);

    const rawRecipients: unknown[] = Array.isArray(body?.recipients) ? body.recipients : [];
    const uniqueValidRecipients = Array.from(
      new Set(
        rawRecipients
          .filter((r): r is string => typeof r === 'string')
          .map(r => stripHeaderBreaks(r, 254).toLowerCase())
          .filter(r => !isLikelyFakeEmail(r))
      )
    );
    const skippedCount = rawRecipients.length - uniqueValidRecipients.length;

    if (uniqueValidRecipients.length === 0) {
      return sendJson(res, 200, { ok: true, sent: 0, skipped: skippedCount, message: 'No valid email recipients.' });
    }

    // Strict authorization matrix:
    // - Non-privileged users may only send peer/supervisor swap or leave notifications to <= 5 recipients
    if (!isPrivileged) {
      if (category !== 'swap' && category !== 'leave') {
        return sendJson(res, 403, {
          ok: false,
          error: 'Only Admin, Supervisor, or Manager accounts can send this email type.',
        });
      }
      if (uniqueValidRecipients.length > 5) {
        return sendJson(res, 403, {
          ok: false,
          error: 'Employees can notify up to 5 recipients per request.',
        });
      }
    } else if (uniqueValidRecipients.length > 150) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Maximum 150 recipients per email batch.',
      });
    }

    const subject = stripHeaderBreaks(body?.subject, 180);
    const title = stripHeaderBreaks(body?.title || subject, 180);
    const bodyText = String(body?.body || '').trim().slice(0, 4000);

    if (!subject || !bodyText) {
      return sendJson(res, 400, { ok: false, error: 'Subject and body text are required.' });
    }

    const rawDetails = Array.isArray(body?.details) ? body.details : [];
    const details: Array<{ label: string; value: string }> = rawDetails
      .slice(0, 10)
      .filter((d: any) => d && typeof d.label === 'string' && typeof d.value === 'string')
      .map((d: any) => ({
        label: stripHeaderBreaks(d.label, 80),
        value: stripHeaderBreaks(d.value, 240),
      }));

    const actionUrl = buildSafeActionUrl(body?.actionPath, req);
    const actionLabel =
      typeof body?.actionLabel === 'string'
        ? stripHeaderBreaks(body.actionLabel, 60)
        : undefined;

    // Sender display name & reply-to are strictly derived from the verified caller profile (anti-spoofing)
    const verifiedCallerName = stripHeaderBreaks(
      auth.profile.name || auth.tokenInfo.email?.split('@')[0] || 'موظف قسم الأشعة',
      80
    );
    const verifiedCallerEmail = (auth.profile.email || auth.tokenInfo.email || '').trim().toLowerCase();
    const replyToEmail =
      verifiedCallerEmail && !isLikelyFakeEmail(verifiedCallerEmail) ? verifiedCallerEmail : undefined;

    const safeReplyName = stripHeaderBreaks(verifiedCallerName.replace(/["<>]/g, ''), 120);
    const displayFromName = stripHeaderBreaks(`${safeReplyName} — عبر نظام الأشعة`, 120);

    const rawTables = Array.isArray(body?.tables) ? body.tables : [];
    const tables: EmailTableSection[] = rawTables
      .slice(0, 6)
      .filter((tbl: any) => tbl && typeof tbl.title === 'string' && Array.isArray(tbl.headers) && Array.isArray(tbl.rows))
      .map((tbl: any) => {
        const safeHeaders = tbl.headers
          .slice(0, 6)
          .map((h: any) => stripHeaderBreaks(String(h ?? ''), 60))
          .filter(Boolean);
        const safeRows = tbl.rows
          .slice(0, 60)
          .filter((r: any) => Array.isArray(r))
          .map((r: any[]) => safeHeaders.map((_: string, idx: number) => stripHeaderBreaks(String(r[idx] ?? ''), 160)));
        const rawAccent = typeof tbl.accent === 'string' ? tbl.accent.trim() : '';
        return {
          title: stripHeaderBreaks(tbl.title, 100),
          accent: /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : undefined,
          headers: safeHeaders,
          rows: safeRows,
        };
      })
      .filter((tbl: EmailTableSection) => tbl.title && tbl.headers.length > 0 && tbl.rows.length > 0);

    const shortBody = typeof body?.shortBody === 'string' ? body.shortBody.trim().slice(0, 2000) : '';
    const htmlBodyText = tables.length > 0 && shortBody ? shortBody : bodyText;

    const html = buildBrandedEmailHtml({
      category,
      title,
      bodyText: htmlBodyText,
      senderName: verifiedCallerName,
      replyToEmail,
      details,
      tables,
      actionUrl,
      actionLabel,
    });

    try {
      const transporter = createSmtpTransporter(cfg);

      const tablesPlainText = tables
        .map(tbl => {
          const rowsTxt = tbl.rows
            .map(r => `• ${r.filter(v => v && v !== '—').join(' | ')}`)
            .join('\n');
          return `\n\n[${tbl.title}]\n${rowsTxt}`;
        })
        .join('');

      // For single recipient send directly; for multi-recipient use BCC so staff emails stay private
      const mailOptions: SendMailOptions = {
        from: `"${displayFromName}" <${cfg.user}>`,
        subject,
        text: `${title}\n\n${bodyText}${tablesPlainText}${actionUrl ? `\n\n${actionUrl}` : ''}`,
        html,
        ...(replyToEmail ? { replyTo: `"${safeReplyName}" <${replyToEmail}>` } : {}),
      };

      if (uniqueValidRecipients.length === 1) {
        mailOptions.to = uniqueValidRecipients[0];
      } else {
        mailOptions.to = cfg.user;
        mailOptions.bcc = uniqueValidRecipients;
      }

      await transporter.sendMail(mailOptions);

      return sendJson(res, 200, {
        ok: true,
        sent: uniqueValidRecipients.length,
        skipped: skippedCount,
      });
    } catch (err: any) {
      return sendJson(res, 502, {
        ok: false,
        error: err?.message || 'Failed to deliver email via SMTP.',
      });
    }
  } catch (err: any) {
    return sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Unexpected email service error.',
    });
  }
}
