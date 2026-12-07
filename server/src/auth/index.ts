import { Router, json } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { rpc, isRecord } from '../supabase';
import { createTokens, hashToken, readAccess, readRefresh, setRefresh } from './tokens';
import { credentials, passwordChange, registration } from './validation';

const router = Router();
const accessLifetime = 900;

const created = 201;
const noContent = 204;

const status = {
  invalidInput: 400,
  unauthorized: 401,
  forbidden: 403,
  registrationDenied: 409,
  rateLimited: 429,
  unavailable: 503,
};

function reject(res: Response, error: keyof typeof status): void {
  res.status(status[error]).json({ error });
}

function failed(res: Response, data: Record<string, unknown>): boolean {
  const { error } = data;

  if (error === undefined) {
    return false;
  }

  if (error === 'rate_limited') {
    reject(res, 'rateLimited');
  }
  else if (error === 'registration_denied') {
    reject(res, 'registrationDenied');
  }
  else if (error === 'unauthorized') {
    reject(res, 'unauthorized');
  }
  else {
    reject(res, 'unavailable');
  }

  return true;
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');

  if (req.method === 'POST' && (req.get('sec-fetch-site') === 'cross-site' || !req.is('application/json'))) {
    reject(res, 'forbidden');

    return;
  }

  next();
});

router.use(json({ limit: '8kb' }));

router.post('/register', async (req, res) => {
  const input = registration(req.body);

  if (!input) {
    reject(res, 'invalidInput');

    return;
  }

  const data = await rpc('gm_register', input);

  if (!failed(res, data)) {
    if (data['registered'] !== true) {
      reject(res, 'unavailable');

      return;
    }

    res.status(created).json({ registered: true });
  }
});

async function issueTokens(req: Request, res: Response, action: 'login' | 'refresh'): Promise<void> {
  const tokens = createTokens();
  let data: Record<string, unknown> = {};

  if (action === 'login') {
    const input = credentials(req.body);

    if (!input) {
      reject(res, 'invalidInput');

      return;
    }

    data = await rpc('gm_login', { ...input, ...tokens.hashes });
  }
  else {
    const refresh = readRefresh(req);

    if (!refresh) {
      reject(res, 'unauthorized');

      return;
    }

    data = await rpc('gm_session', { action, hash: hashToken(refresh), ...tokens.hashes });
  }

  if (failed(res, data)) {
    return;
  }

  const { mustChangePassword } = data;
  const expiresIn = data['expiresIn'] ?? accessLifetime;

  if (typeof mustChangePassword !== 'boolean' || typeof expiresIn !== 'number') {
    reject(res, 'unavailable');

    return;
  }

  setRefresh(req, res, tokens.refresh);
  res.json({ accessToken: tokens.access, tokenType: 'Bearer', expiresIn, mustChangePassword });
}

router.post('/login', async (req, res) => issueTokens(req, res, 'login'));
router.post('/refresh', async (req, res) => issueTokens(req, res, 'refresh'));

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const access = readAccess(req);

  if (!access) {
    reject(res, 'unauthorized');

    return;
  }

  const user = await rpc('gm_session', { action: 'me', hash: hashToken(access) });

  if (failed(res, user)) {
    return;
  }

  if (typeof user['id'] !== 'number' || typeof user['mustChangePassword'] !== 'boolean') {
    reject(res, 'unavailable');

    return;
  }

  if (user['mustChangePassword']) {
    reject(res, 'forbidden');

    return;
  }

  res.locals['user'] = user;
  next();
}

router.get('/me', requireAuth, (_req, res) => {
  res.json(res.locals['user']);
});

router.post('/password', async (req, res) => {
  const access = readAccess(req);
  const input = passwordChange(req.body);

  if (!access || !input) {
    reject(res, access ? 'invalidInput' : 'unauthorized');

    return;
  }

  const data = await rpc('gm_session', { action: 'password', hash: hashToken(access), ...input });

  if (failed(res, data)) {
    return;
  }

  if (data['changed'] === true) {
    setRefresh(req, res);
    res.status(noContent).end();
  }
  else {
    reject(res, 'unavailable');
  }
});

router.post('/logout', async (req, res) => {
  const refresh = readRefresh(req);

  if (refresh) {
    const data = await rpc('gm_session', { action: 'logout', hash: hashToken(refresh) });

    if (data['loggedOut'] !== true) {
      reject(res, 'unavailable');

      return;
    }
  }

  setRefresh(req, res);
  res.status(noContent).end();
});

router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (isRecord(error) && typeof error['status'] === 'number' && error['status'] < status.unavailable
    && typeof error['type'] === 'string') {
    reject(res, 'invalidInput');

    return;
  }

  reject(res, 'unavailable');
});

export default router;
