import { auth } from '../firebase';

export type EmailCategory =
  | 'schedule'
  | 'swap'
  | 'leave'
  | 'certificate'
  | 'action'
  | 'announcement'
  | 'general';

export interface EmailStatusResponse {
  ok: boolean;
  configured: boolean;
  isPrivileged?: boolean;
  fromHint?: string;
}

export interface EmailTableSection {
  title: string;
  accent?: string;
  headers: string[];
  rows: string[][];
}

export interface SendEmailPayload {
  category: EmailCategory;
  recipients: string[];
  subject: string;
  title?: string;
  body: string;
  shortBody?: string;
  details?: Array<{ label: string; value: string }>;
  tables?: EmailTableSection[];
  actionPath?: string;
  actionLabel?: string;
}

export interface SendEmailResult {
  ok: boolean;
  sent?: number;
  skipped?: number;
  notConfigured?: boolean;
  error?: string;
}

let cachedStatus: { value: EmailStatusResponse; expiresAt: number } | null = null;

async function getBearerHeader(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

export async function checkEmailStatus(forceRefresh = false): Promise<EmailStatusResponse> {
  if (!forceRefresh && cachedStatus && Date.now() < cachedStatus.expiresAt) {
    return cachedStatus.value;
  }
  try {
    const authHeader = await getBearerHeader();
    if (!authHeader) return { ok: false, configured: false };
    const resp = await fetch('/api/email/status', {
      headers: { Authorization: authHeader },
    });
    if (!resp.ok) return { ok: false, configured: false };
    const data = (await resp.json()) as EmailStatusResponse;
    cachedStatus = { value: data, expiresAt: Date.now() + 60_000 };
    return data;
  } catch {
    return { ok: false, configured: false };
  }
}

export async function sendOptionalEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
  const cleanRecipients = Array.from(
    new Set(
      (payload.recipients || [])
        .map(r => String(r || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );
  if (cleanRecipients.length === 0) {
    return { ok: true, sent: 0, skipped: payload.recipients?.length || 0 };
  }

  try {
    const authHeader = await getBearerHeader();
    if (!authHeader) {
      return { ok: false, error: 'يجب تسجيل الدخول لإرسال البريد الإلكتروني.' };
    }

    const resp = await fetch('/api/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        ...payload,
        recipients: cleanRecipients,
      }),
    });

    const data: any = await resp.json().catch(() => ({}));
    if (resp.status === 501 && data?.code === 'SMTP_NOT_CONFIGURED') {
      return {
        ok: false,
        notConfigured: true,
        error: 'خدمة البريد غير مفعّلة بعد على الخادم (أضف SMTP_USER و SMTP_PASS).',
      };
    }
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `HTTP ${resp.status}`,
      };
    }

    return {
      ok: true,
      sent: Number(data.sent || 0),
      skipped: Number(data.skipped || 0),
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'تعذر الاتصال بخدمة البريد الإلكتروني.',
    };
  }
}

export async function sendTestEmail(toEmail?: string): Promise<{ ok: boolean; sentTo?: string; notConfigured?: boolean; error?: string }> {
  try {
    const authHeader = await getBearerHeader();
    if (!authHeader) {
      return { ok: false, error: 'يجب تسجيل الدخول أولاً.' };
    }
    const resp = await fetch('/api/email/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify(toEmail ? { to: toEmail.trim().toLowerCase() } : {}),
    });
    const data: any = await resp.json().catch(() => ({}));
    if (resp.status === 501 && data?.code === 'SMTP_NOT_CONFIGURED') {
      return {
        ok: false,
        notConfigured: true,
        error: 'خدمة البريد غير مفعّلة بعد — يرجى إضافة SMTP_USER و SMTP_PASS في أسرار الخادم.',
      };
    }
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${resp.status}` };
    }
    return { ok: true, sentTo: data.sentTo };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'تعذر إرسال رسالة الاختبار.' };
  }
}

export function formatEmailOutcomeSuffix(res: SendEmailResult, isAr: boolean): string {
  if (res.notConfigured) {
    return isAr ? ' (الإيميل غير مفعّل بعد على الخادم)' : ' (Email SMTP not configured yet)';
  }
  if (!res.ok) {
    return isAr ? ' (تعذر إرسال الإيميل)' : ' (Email delivery failed)';
  }
  if ((res.sent || 0) === 0) {
    return isAr ? ' (لا توجد إيميلات حقيقية صالحة للإرسال)' : ' (No valid recipient emails)';
  }
  return isAr
    ? ` + تم الإرسال بالإيميل (${res.sent})`
    : ` + Emailed (${res.sent})`;
}
