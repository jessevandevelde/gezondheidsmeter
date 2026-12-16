const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const app = require('../dist/app').default;

const originalFetch = globalThis.fetch;
const calls = [];
let replies;

// Same approach as auth.test.cjs: call Express directly, without a TCP port.
function request(path, { method = 'GET', headers, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = new IncomingMessage(new Socket());
    req.method = method;
    req.url = '/api/team' + path;
    req.headers = { host: 'localhost', ...Object.fromEntries(new Headers(headers)) };
    if (body) {
      req.headers['content-length'] = String(Buffer.byteLength(body));
      req.push(Buffer.from(body));
    }
    req.push(null);
    const res = new ServerResponse(req);
    res.end = chunk => {
      resolve(new Response(chunk || null, { status: res.statusCode, headers: res.getHeaders() }));
      return res;
    };
    app(req, res, error => reject(error ?? new Error('Route not found: ' + path)));
  });
}

const auth = { Authorization: 'Bearer ' + 'x'.repeat(43) };
const get = () => request('', { headers: auth });
const remove = (path, headers = {}) => request(path, { method: 'DELETE', headers: { ...auth, ...headers } });
const post = (path, data = {}, headers = {}) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...auth, ...headers },
  body: JSON.stringify(data),
});
const teamCalls = () => calls.filter(call => call.name !== 'gm_session');

const invitation = { id: 4, label: 'Sam', code: 'AB12CD34', token: 'a'.repeat(64), createdAt: '2026-12-16T10:00:00Z' };
const member = { id: 9, firstName: 'Test', lastName: 'Lid', email: 'lid@example.org', joinedAt: '2026-12-01T10:00:00Z', revokedAt: null };
const overview = {
  team: 'Team A',
  licenses: { total: 30, inUse: 6, outstanding: 2, available: 22 },
  invitations: [invitation],
  members: [member],
};

before(() => {
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_mock';

  globalThis.fetch = async (url, options) => {
    const name = String(url).split('/rpc/')[1];
    calls.push({ name, body: JSON.parse(options.body) });
    return Response.json(replies[name]);
  };
});

beforeEach(() => {
  calls.length = 0;
  replies = {
    gm_session: { id: 7, role: 'team_admin', teamId: 1, mustChangePassword: false },
    gm_team_overview: overview,
    gm_team_invite: invitation,
    gm_team_invite_delete: { deleted: true },
    gm_team_member_revoke: { revoked: true },
  };
});

after(() => {
  globalThis.fetch = originalFetch;
});

test('only a logged in team admin reaches the team functions', async () => {
  for (const role of ['gebruiker', 'super_admin', undefined]) {
    replies.gm_session = { id: 7, role, mustChangePassword: false };
    assert.equal((await get()).status, 403);
    assert.equal((await post('/invitations', { label: 'Sam' })).status, 403);
    assert.equal((await remove('/invitations/4')).status, 403);
    assert.equal((await post('/members/9/revoke')).status, 403);
  }
  replies.gm_session = { error: 'unauthorized' };
  assert.equal((await get()).status, 401);
  assert.equal((await request('')).status, 401);
  assert.equal(teamCalls().length, 0);
});

test('overview gives licences, invitations and members and drops unknown fields', async () => {
  replies.gm_team_overview = { ...overview, members: [{ ...member, weightKg: 80, score: 12 }] };
  const response = await get();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), overview);
  assert.deepEqual(teamCalls(), [{ name: 'gm_team_overview', body: { p_admin: 7 } }]);
});

test('a new link uses the admin from the session and ignores a submitted team', async () => {
  const response = await post('/invitations', { label: '  Sam ', teamId: 99, admin: 1 });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), invitation);
  assert.deepEqual(teamCalls(), [{ name: 'gm_team_invite', body: { p_admin: 7, p_label: 'Sam' } }]);
  replies.gm_team_invite = { error: 'no_license' };
  const full = await post('/invitations', { label: 'Sam' });
  assert.equal(full.status, 409);
  assert.deepEqual(await full.json(), { error: 'noLicense' });
});

test('wrong labels and ids do not reach the database', async () => {
  for (const label of [undefined, '', '   ', 5, 'a'.repeat(101), 'a\u0000b']) {
    assert.equal((await post('/invitations', { label })).status, 400);
  }
  for (const id of ['0', '-1', '1.5', 'abc', '2147483648']) {
    assert.equal((await remove('/invitations/' + id)).status, 400);
    assert.equal((await post('/members/' + id + '/revoke')).status, 400);
  }
  assert.equal(teamCalls().length, 0);
});

test('deleting a link and revoking a member', async () => {
  assert.equal((await remove('/invitations/4')).status, 204);
  assert.equal((await post('/members/9/revoke')).status, 204);
  assert.deepEqual(teamCalls(), [
    { name: 'gm_team_invite_delete', body: { p_admin: 7, p_invitation: 4 } },
    { name: 'gm_team_member_revoke', body: { p_admin: 7, p_member: 9 } },
  ]);
  replies.gm_team_invite_delete = { error: 'not_found' };
  replies.gm_team_member_revoke = { error: 'not_found' };
  assert.equal((await remove('/invitations/4')).status, 404);
  assert.equal((await post('/members/9/revoke')).status, 404);
});

test('cross-site requests are refused', async () => {
  const crossSite = { 'Sec-Fetch-Site': 'cross-site' };
  assert.equal((await post('/invitations', { label: 'Sam' }, crossSite)).status, 403);
  assert.equal((await remove('/invitations/4', crossSite)).status, 403);
  assert.equal((await post('/members/9/revoke', {}, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal(calls.length, 0);
});

test('database problems give 503 without details', async () => {
  replies.gm_team_overview = { team: 'Team A' };
  const response = await get();
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'unavailable' });
  replies.gm_team_invite = { error: 'internal details' };
  assert.equal((await post('/invitations', { label: 'Sam' })).status, 503);
  replies.gm_team_member_revoke = {};
  assert.equal((await post('/members/9/revoke')).status, 503);
});
