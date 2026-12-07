const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const app = require('../dist/app').default;

const originalFetch = globalThis.fetch;
const base = '/api/auth/';
const hash = value => createHash('sha256').update(value).digest('hex');
const credentials = { email: ' Test@Example.org ', password: 'test password!' };
const calls = [];
let reply;

// Exercise the Express middleware and route handlers without opening a TCP port.
function request(path, { method = 'GET', headers, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = new IncomingMessage(new Socket());
    req.method = method;
    req.url = path;
    req.headers = { host: 'localhost', ...Object.fromEntries(new Headers(headers)) };
    if (body) {
      req.headers['content-length'] = String(Buffer.byteLength(body));
      req.push(Buffer.from(body));
    }
    req.push(null);
    const res = new ServerResponse(req);
    res.end = chunk => {
      resolve(new Response(chunk ?? null, { status: res.statusCode, headers: res.getHeaders() }));
      return res;
    };
    app(req, res, error => reject(error ?? new Error('Route not found: ' + path)));
  });
}

before(() => {
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_mock';
  process.env.NODE_ENV = 'production';

  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), headers: new Headers(options.headers), body: JSON.parse(options.body) });
    return Response.json(reply);
  };
});

beforeEach(() => {
  calls.length = 0;
  reply = { error: 'unauthorized' };
});

after(() => {
  globalThis.fetch = originalFetch;
});

function post(path, data = {}, headers = {}) {
  return request(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
}

function me(token) {
  return request(base + 'me', { headers: { Authorization: 'Bearer ' + token } });
}

test('login, profile, rotation and logout use hashes and a separate HttpOnly cookie', async () => {
  reply = { mustChangePassword: false };
  const response = await post('login', credentials);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.expiresIn, 900);
  assert.equal(body.tokenType, 'Bearer');
  assert.match(body.accessToken, /^[\w-]{43}$/);
  const cookie = response.headers.get('set-cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/auth']) {
    assert.ok(cookie.includes(flag));
  }
  const refresh = cookie.split(';')[0].split('=')[1];
  assert.equal(JSON.stringify(body).includes(refresh), false);
  assert.equal(calls[0].url, 'https://test.supabase.co/rest/v1/rpc/gm_login');
  assert.equal(calls[0].headers.get('apikey'), 'sb_secret_mock');
  assert.deepEqual(calls[0].body, {
    p_email: 'test@example.org',
    p_password: credentials.password,
    p_access: hash(body.accessToken),
    p_refresh: hash(refresh),
  });

  reply = { id: 7, role: 'gebruiker', mustChangePassword: false };
  assert.deepEqual(await (await me(body.accessToken)).json(), reply);
  assert.deepEqual(calls[1].body, { p_action: 'me', p_hash: hash(body.accessToken) });

  reply = { mustChangePassword: false, expiresIn: 432 };
  const rotated = await post('refresh', {}, { Cookie: 'other=abc; gm_refresh=' + refresh });
  const next = await rotated.json();
  const nextCookie = rotated.headers.get('set-cookie').split(';')[0];
  assert.notEqual(next.accessToken, body.accessToken);
  assert.notEqual(nextCookie, 'gm_refresh=' + refresh);
  assert.equal(next.expiresIn, 432);
  assert.deepEqual(calls[2].body, {
    p_action: 'refresh', p_hash: hash(refresh),
    p_access: hash(next.accessToken), p_refresh: hash(nextCookie.split('=')[1]),
  });

  reply = { loggedOut: true };
  const end = await post('logout', {}, { Cookie: nextCookie });
  assert.equal(end.status, 204);
  assert.match(end.headers.get('set-cookie'), /gm_refresh=;/);
  assert.deepEqual(calls[3].body, { p_action: 'logout', p_hash: calls[2].body.p_refresh });
});

test('invalid input, cross-site requests and missing credentials do not reach Supabase', async () => {
  assert.equal((await me('invalid')).status, 401);
  assert.equal((await post('refresh', { refreshToken: 'a'.repeat(43) })).status, 401);
  assert.equal((await post('login', { ...credentials, password: 'ä'.repeat(37) })).status, 400);
  assert.equal((await post('login', { email: [credentials.email] })).status, 400);
  assert.equal((await post('logout', {}, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal((await post('refresh', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  const malformed = await request(base + 'login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"password":',
  });
  assert.equal(malformed.status, 400);
  assert.equal(calls.length, 0);
});

test('registration requires an invitation and consent and ignores submitted privileges', async () => {
  const form = {
    ...credentials, firstName: 'Test', lastName: 'User', birthDate: '2000-01-01',
    privacyAccepted: true, privacyVersion: '1', invitationToken: 'a'.repeat(64),
    role: 'super_admin', teamId: 999,
  };
  for (const invalid of [{ privacyAccepted: false }, { birthDate: '2025-02-29' }, { invitationToken: '' }]) {
    assert.equal((await post('register', { ...form, ...invalid })).status, 400);
  }
  assert.equal(calls.length, 0);
  reply = { registered: true };
  assert.equal((await post('register', form)).status, 201);
  assert.equal(calls[0].url, 'https://test.supabase.co/rest/v1/rpc/gm_register');
  assert.deepEqual(calls[0].body, {
    p_email: 'test@example.org', p_password: form.password, p_invitation: form.invitationToken,
    p_first_name: 'Test', p_last_name: 'User', p_birth_date: '2000-01-01', p_privacy_version: '1',
  });
  reply = { error: 'registration_denied' };
  assert.equal((await post('register', form)).status, 409);
});

test('bad credentials, expired sessions, rate limits and service failures fail closed', async () => {
  assert.equal((await post('login', credentials)).status, 401);
  assert.equal((await me('x'.repeat(43))).status, 401);
  assert.equal((await post('refresh', {}, { Cookie: 'gm_refresh=' + 'z'.repeat(43) })).status, 401);
  reply = { error: 'rate_limited' };
  assert.equal((await post('login', credentials)).status, 429);
  reply = { error: 'internal details' };
  const result = await post('login', credentials);
  assert.equal(result.status, 503);
  assert.deepEqual(await result.json(), { error: 'unavailable' });
  assert.equal(result.headers.has('set-cookie'), false);
  const key = process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SECRET_KEY;
  try {
    assert.equal((await post('login', credentials)).status, 503);
  } finally {
    process.env.SUPABASE_SECRET_KEY = key;
  }
});

test('forced password change blocks profile and ends the session after success', async () => {
  const token = 'x'.repeat(43);
  reply = { id: 7, mustChangePassword: true };
  assert.equal((await me(token)).status, 403);
  reply = { changed: true };
  const payload = { currentPassword: 'old', newPassword: 'new password!' };
  const result = await post('password', payload, { Authorization: 'Bearer ' + token });
  assert.equal(result.status, 204);
  assert.match(result.headers.get('set-cookie'), /gm_refresh=;/);
  assert.deepEqual(calls[1].body, {
    p_action: 'password', p_hash: hash(token), p_password: 'old', p_new_password: 'new password!',
  });
});
