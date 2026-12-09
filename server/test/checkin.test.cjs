const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const app = require('../dist/app').default;

const originalFetch = globalThis.fetch;
const token = 'x'.repeat(43);
const calls = [];
let replies;

// Same approach as auth.test.cjs: call Express directly, without a TCP port.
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

const auth = { Authorization: 'Bearer ' + token };
const get = path => request('/api/checkin' + path, { headers: auth });
const post = (data, headers = {}) => request('/api/checkin', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...auth, ...headers },
  body: JSON.stringify(data),
});
const rpcCalls = name => calls.filter(call => call.name === name);

const thresholds = { sufficientFrom: 55, goodFrom: 75 };
const questions = {
  date: '2026-12-09',
  checkedIn: false,
  thresholds,
  pillars: [{ id: 1, name: 'Werk & studie', description: null }, { id: 2, name: 'Sport & beweging', description: 'x' }],
  questions: [
    { id: 1, pillarId: 1, text: 'Hoe voelde je je?', type: 'smiley', unit: null, minValue: null, maxValue: null,
      options: [], ranges: [] },
    { id: 2, pillarId: 1, text: 'Pauze genomen?', type: 'ja_nee', unit: null, minValue: null, maxValue: null,
      options: [{ id: 1, label: 'Ja', score: 100 }, { id: 2, label: 'Nee', score: 25 }], ranges: [] },
    { id: 3, pillarId: 2, text: 'Minuten bewogen?', type: 'getal', unit: 'minuten', minValue: 0, maxValue: 600,
      options: [], ranges: [{ minValue: 0, maxValue: 30, score: 40 }, { minValue: 30, maxValue: 601, score: 75 }] },
  ],
};
const result = {
  checkedIn: true, date: '2026-12-09', total: 82, streak: 2, longestStreak: 5, thresholds,
  pillars: [
    { id: 1, name: 'Werk & studie', score: 88, texts: { goed: 'G1', voldoende: 'V1', onvoldoende: 'O1' } },
    { id: 2, name: 'Sport & beweging', score: 54, texts: { goed: 'G2', voldoende: 'V2', onvoldoende: 'O2' } },
  ],
};
const answers = [{ questionId: 1, value: 4 }, { questionId: 2, optionIds: [1] }, { questionId: 3, value: 30 }];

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
    gm_session: { id: 7, role: 'gebruiker', mustChangePassword: false },
    gm_checkin_questions: questions,
    gm_checkin_submit: { checkinId: 283 },
    gm_checkin_result: result,
  };
});

after(() => {
  globalThis.fetch = originalFetch;
});

test('without a valid session nothing is read', async () => {
  replies.gm_session = { error: 'unauthorized' };
  assert.equal((await get('')).status, 401);
  assert.equal((await request('/api/checkin')).status, 401);
  assert.equal(calls.filter(call => call.name !== 'gm_session').length, 0);
});

test('questions are shown per pillar without scores or ranges', async () => {
  const response = await get('');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.checkedIn, false);
  assert.equal(body.pillars.length, 2);
  assert.deepEqual(body.questions[1].options, [{ id: 1, label: 'Ja' }, { id: 2, label: 'Nee' }]);
  assert.equal(body.questions[2].unit, 'minuten');
  assert.equal(JSON.stringify(body).includes('score'), false);
  assert.equal(JSON.stringify(body).includes('ranges'), false);
  assert.deepEqual(rpcCalls('gm_checkin_questions')[0].body, { p_user: 7 });
});

test('a new check-in is scored on the server, saved and returns the result with labels', async () => {
  const response = await post({ answers, userId: 99, total: 100 });
  assert.equal(response.status, 201);
  const [submit] = rpcCalls('gm_checkin_submit');
  // Pillar 1: (75 + 100) / 2 = 87.5 -> 88. Pillar 2: 75. Day: (88 + 75) / 2 = 81.5 -> 82.
  assert.equal(submit.body.p_user, 7);
  assert.equal(submit.body.p_total, 82);
  assert.deepEqual(submit.body.p_pillars, [{ pillarId: 1, score: 88 }, { pillarId: 2, score: 75 }]);
  assert.deepEqual(submit.body.p_answers, [
    { questionId: 1, optionIds: [], value: 4, score: 75 },
    { questionId: 2, optionIds: [1], value: null, score: 100 },
    { questionId: 3, optionIds: [], value: 30, score: 75 },
  ]);
  const body = await response.json();
  assert.equal(body.label, 'goed');
  assert.equal(body.streak, 2);
  assert.deepEqual(body.pillars, [
    { id: 1, name: 'Werk & studie', score: 88, label: 'goed', text: 'G1' },
    { id: 2, name: 'Sport & beweging', score: 54, label: 'onvoldoende', text: 'O2' },
  ]);
  assert.deepEqual(rpcCalls('gm_checkin_result')[0].body, { p_user: 7 });
});

test('sending again on the same day gives the existing check-in and saves nothing', async () => {
  replies.gm_checkin_questions = { ...questions, checkedIn: true };
  const response = await post({ answers });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).total, 82);
  assert.equal(rpcCalls('gm_checkin_submit').length, 0);

  // Two requests at the same moment: the database answers duplicate for the second one.
  replies.gm_checkin_questions = questions;
  replies.gm_checkin_submit = { duplicate: true };
  const second = await post({ answers });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).checkedIn, true);
});

test('missing, double or wrong answers are refused before saving', async () => {
  const invalid = [
    {},
    { answers: [] },
    { answers: 'all' },
    { answers: [{ questionId: '1', value: 4 }] },
    { answers: [{ questionId: 1, optionIds: [1.5] }] },
    { answers: answers.slice(0, 2) },
    { answers: [...answers, answers[0]] },
    { answers: [answers[0], { questionId: 2, optionIds: [1, 2] }, answers[2]] },
    { answers: [answers[0], answers[1], { questionId: 3, value: 601 }] },
    { answers: [{ questionId: 1, value: 6 }, answers[1], answers[2]] },
  ];
  for (const data of invalid) {
    assert.equal((await post(data)).status, 400, JSON.stringify(data));
  }
  assert.equal(rpcCalls('gm_checkin_submit').length, 0);
});

test('cross-site and non-JSON requests are refused', async () => {
  assert.equal((await post({ answers }, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await post({ answers }, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal(calls.length, 0);
});

test('result of today, also when there is no check-in yet', async () => {
  const done = await (await get('/result')).json();
  assert.equal(done.total, 82);
  assert.equal(done.label, 'goed');
  replies.gm_checkin_result = { checkedIn: false };
  assert.deepEqual(await (await get('/result')).json(), { checkedIn: false });
});

test('database problems give 503 without details', async () => {
  replies.gm_checkin_questions = { questions: 'kapot' };
  const response = await get('');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'unavailable' });
  replies.gm_checkin_questions = questions;
  replies.gm_checkin_submit = { error: 'something' };
  assert.equal((await post({ answers })).status, 503);
});
