const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');

test('a saved recovery code is single-use and resetting the password revokes sessions', { timeout: 15000 }, async (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'todo-recovery-'));
  const dbPath = path.join(directory, 'tasks.sqlite');
  const previousDbPath = process.env.DB_PATH;
  let server;
  let db;
  t.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    db?.close();
    rmSync(directory, { recursive: true, force: true });
  });

  const preUpgrade = new DatabaseSync(dbPath);
  preUpgrade.exec("CREATE TABLE migrations (name TEXT PRIMARY KEY); INSERT INTO migrations VALUES ('import-json');");
  preUpgrade.close();
  process.env.DB_PATH = dbPath;
  try {
    server = require('../index').listen(0, '127.0.0.1');
    db = require('../db/database');
  } finally {
    if (previousDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = previousDbPath;
  }
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(url, body, session) {
    const headers = {};
    if (session) headers.Cookie = session;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['X-Todo-Request'] = '1';
    }
    const response = await fetch(baseUrl + url, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      cookie: response.headers.get('set-cookie')?.split(';', 1)[0],
      data: response.status === 204 ? undefined : await response.json(),
    };
  }

  const credentials = { username: 'recovery-user', password: 'testPW' };
  const registration = await request('/auth/register', credentials);
  assert.equal(registration.status, 201);
  const originalCode = registration.data.recoveryCode;
  assert.match(originalCode, /^(?:[0-9A-F]{8}-){3}[0-9A-F]{8}$/);
  const storedHash = createHash('sha256').update(originalCode.replaceAll('-', '').toLowerCase()).digest('hex');
  assert.equal(db.prepare('SELECT code_hash FROM password_recovery_codes').get().code_hash, storedHash);
  assert.equal((await request('/auth/recovery-code', credentials)).status, 401);
  assert.deepEqual((await request('/auth/session', undefined, registration.cookie)).data, { username: credentials.username });
  assert.equal((await request('/tasks', { text: 'Saved task' }, registration.cookie)).status, 201);

  const secondSession = await request('/auth/login', credentials);
  assert.equal(secondSession.status, 200);
  assert.deepEqual(secondSession.data, { username: credentials.username });
  assert.equal((await request('/auth/recovery-code', { password: 'not-the-password' }, secondSession.cookie)).status, 400);
  const replacement = await request('/auth/recovery-code', { password: credentials.password }, secondSession.cookie);
  assert.equal(replacement.status, 200);
  assert.notEqual(replacement.data.recoveryCode, originalCode);

  const newPassword = 'new-test-password';
  const reset = (recoveryCode, username = credentials.username) => request('/auth/reset-password', {
    username, password: newPassword, recoveryCode,
  });
  const rejected = await reset(originalCode);
  assert.equal(rejected.status, 400);
  assert.deepEqual(await reset(originalCode, 'unknown-user'), rejected);
  const codeWithSpaces = replacement.data.recoveryCode.toLowerCase().replaceAll('-', ' ');
  const results = await Promise.all([reset(codeWithSpaces), reset(codeWithSpaces)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [204, 400]);
  assert.equal(results.find(({ status }) => status === 204).cookie, undefined);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM password_recovery_codes').get().count, 0);

  for (const { cookie } of [registration, secondSession]) {
    assert.equal((await request('/auth/session', undefined, cookie)).status, 401);
  }
  assert.equal((await request('/auth/login', credentials)).status, 401);
  const newSession = await request('/auth/login', { ...credentials, password: newPassword });
  assert.equal(newSession.status, 200);
  const tasks = await request('/tasks', undefined, newSession.cookie);
  assert.deepEqual(tasks.data.map(({ text }) => text), ['Saved task']);
});
