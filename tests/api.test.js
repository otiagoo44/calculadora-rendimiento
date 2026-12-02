import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/registro.js';
import { defaultTalk } from '../src/lib/talk.js';

test('the private link unlocks the registry and only the talk is readable publicly', async (context) => {
  const secret = 'test-only-secret-for-ficha-de-cancha-0001';
  const env = {
    ACCESS_LINK_SECRET: secret, SUPABASE_URL: 'https://test.supabase.example', SUPABASE_PUBLISHABLE_KEY: 'publishable-for-tests', CANCHA_SERVER_TOKEN: 'a'.repeat(64),
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  context.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const database = [];
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    database.push({ path: url.pathname, payload: options.body && JSON.parse(options.body) });
    if (JSON.parse(options.body).operation === 'talk') return Response.json(defaultTalk);
    return Response.json([]);
  });
  async function call(request) {
    const reply = {
      headers: {}, statusCode: 0, body: null,
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    await handler({ method: 'GET', headers: {}, query: {}, ...request }, reply);
    assert.equal(reply.headers['Cache-Control'], 'private, no-store');
    return reply;
  }
  const post = (body, cookie = '') => call({ method: 'POST', headers: { 'content-type': 'application/json', cookie }, body });
  assert.equal((await call({})).statusCode, 401);
  assert.equal((await call({ query: { rendimiento: '1' } })).statusCode, 401);
  assert.equal((await post({ action: 'save-talk', talk: defaultTalk })).statusCode, 401);
  assert.equal(database.length, 0);
  assert.deepEqual((await call({ query: { charla: '1' } })).body, { talk: defaultTalk });
  assert.equal(database[0].path, '/rest/v1/rpc/cancha_registro');

  const session = await post({ action: 'access', token: secret });
  assert.equal(session.statusCode, 200);
  assert.match(session.headers['Set-Cookie'], /Secure; HttpOnly; SameSite=Strict; Path=\//);
  const cookie = session.headers['Set-Cookie'].split(';')[0];
  assert.ok(!cookie.includes(secret));
  assert.equal((await call({ headers: { cookie: cookie + 'abc' } })).statusCode, 401);
  assert.deepEqual((await call({ headers: { cookie } })).body, { records: [] });

  const measurement = {
    requestId: 'a37fd415-d206-4bfa-b53c-0cce61aeba55', ci: '9010026', name: 'Agustín Ejemplo',
    birthDate: '2013-07-19', measuredOn: '2026-11-20', height: '160', weight: '56', waist: '74,5',
    bmi: 8, category: 'expected',
  };
  const saved = await post(measurement, cookie);
  assert.equal(saved.statusCode, 200);
  assert.equal(database.at(-1).payload.operation, 'save-measurement');
  assert.equal(database.at(-1).payload.payload.category, 'overweight');
  assert.equal(database.at(-1).payload.payload.waistCm, 74.5);
  assert.equal((await post({ ...measurement, action: 'save-performance', date: '2026-11-20', position: 'extremo', jump: '10' }, cookie)).statusCode, 200);
  assert.equal(database.at(-1).payload.operation, 'save-performance');
  assert.equal(database.at(-1).payload.payload.jump, 10);
  assert.equal((await post({ action: 'save-talk', talk: defaultTalk }, cookie)).statusCode, 200);
  assert.match((await post({ action: 'close' }, cookie)).headers['Set-Cookie'], /Max-Age=0/);
});
