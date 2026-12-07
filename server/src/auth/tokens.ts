import { createHash, randomBytes } from 'node:crypto';
import process from 'node:process';
import type { Request, Response, CookieOptions } from 'express';

const tokenBytes = 32;
const cookieName = 'gm_refresh';
const cookieLifetimeMs = 2_592_000_000;
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createTokens(): { access: string, refresh: string, hashes: Record<string, string> } {
  const access = randomBytes(tokenBytes).toString('base64url');
  const refresh = randomBytes(tokenBytes).toString('base64url');

  return { access, refresh, hashes: { access: hashToken(access), refresh: hashToken(refresh) } };
}

export function readAccess(req: Request): string | undefined {
  return /^Bearer ([\w-]{43})$/iu.exec(req.headers.authorization ?? '')?.[1];
}

export function readRefresh(req: Request): string | undefined {
  return /(?:^|;\s*)gm_refresh=([\w-]{43})(?:;|$)/u.exec(req.headers.cookie ?? '')?.[1];
}

export function setRefresh(req: Request, res: Response, token?: string): void {
  const options: CookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env['NODE_ENV'] === 'production' || req.secure || !localHosts.has(req.hostname),
    path: '/api/auth',
  };

  if (token) {
    res.cookie(cookieName, token, { ...options, maxAge: cookieLifetimeMs });
  }
  else {
    res.clearCookie(cookieName, options);
  }
}
