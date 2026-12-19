import { handleEmailAction } from '../../server/emailService';
import { FIREBASE_PROJECT_ID, verifyFirebaseIdToken } from '../_firebaseVerify';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }
  return handleEmailAction('status', req, res, {
    verifyFirebaseIdToken,
    firebaseProjectId: FIREBASE_PROJECT_ID,
  });
}
