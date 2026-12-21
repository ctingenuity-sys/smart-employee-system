import { GoogleGenAI } from '@google/genai';

function sendJson(res: any, status: number, payload: Record<string, any>) {
  res.statusCode = status;
  if (typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  if (typeof res.json === 'function') {
    return res.json(payload);
  }
  res.end(JSON.stringify(payload));
}

function parseBody(req: any): any {
  if (!req?.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    if (typeof res.setHeader === 'function') {
      res.setHeader('Allow', 'POST');
    }
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
    if (!apiKey) {
      return sendJson(res, 500, {
        error: 'Missing GEMINI_API_KEY environment variable on server.',
      });
    }

    const { model, contents, config } = parseBody(req);
    if (!contents) {
      return sendJson(res, 400, { error: 'Missing contents in request body.' });
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: model || 'gemini-2.5-flash',
      contents,
      ...(config ? { config } : {}),
    });

    return sendJson(res, 200, { text: response.text || '' });
  } catch (err: any) {
    console.error('Gemini API proxy error:', err);
    const status = typeof err?.status === 'number' ? err.status : 500;
    return sendJson(res, status, {
      error: err?.message || 'Failed to generate AI response.',
    });
  }
}
