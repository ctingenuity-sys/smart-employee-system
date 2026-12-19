import express from 'express';
import type { Request, Response } from 'express';
import { handleEmailAction } from '../api/_emailCore.js';
import type { EmailAction, EmailCategory, EmailRouterDeps } from '../api/_emailCore.js';

export type { EmailAction, EmailCategory, EmailRouterDeps };
export { handleEmailAction };

export function createEmailRouter(deps: EmailRouterDeps) {
  const router = express.Router();

  router.get('/status', (req: Request, res: Response) => {
    void handleEmailAction('status', req, res, deps);
  });

  router.post('/test', (req: Request, res: Response) => {
    void handleEmailAction('test', req, res, deps);
  });

  router.post('/send', (req: Request, res: Response) => {
    void handleEmailAction('send', req, res, deps);
  });

  return router;
}
