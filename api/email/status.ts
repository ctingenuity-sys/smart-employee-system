import { handleEmailAction, sendJson } from '../_emailCore.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader?.('Allow', 'GET');
    return sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
  }
  return handleEmailAction('status', req, res);
}
