const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');

const hash = (token) => createHash('sha256').update(token).digest('hex');
const password = 'testPW';
const legacyTask = { id: 17, text: 'Существующая задача', priority: 'medium', status: 'active', date: '2026-01-01T00:00:00.000Z' };

test('sessions protect task ownership and the legacy migration preserves existing tasks', { timeout: 15000 }, async (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'todo-auth-'));
  const dbPath = path.join(directory, 'tasks.sqlite');
  let server;
  let db;
  t.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    db?.close();
    rmSync(directory, { recursive: true, force: true });
  });

  const legacy = new DatabaseSync(dbPath);
  legacy.exec(`
    CREATE TABLE migrations (name TEXT PRIMARY KEY);
    INSERT INTO migrations VALUES ('import-json');
    CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT, priority TEXT, status TEXT, date TEXT);
  `);
  legacy.prepare('INSERT INTO tasks VALUES (?, ?, ?, ?, ?)').run(...Object.values(legacyTask));
  legacy.close();

  const previousDbPath = process.env.DB_PATH;
  process.env.DB_PATH = dbPath;
  let app;
  try {
    app = require('../index');
    db = require('../db/database');
  } finally {
    if (previousDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = previousDbPath;
  }
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(url, { method = 'GET', body, session, mutationHeader = true } = {}) {
    const headers = {};
    if (session) headers.Cookie = session;
    if (mutationHeader && method !== 'GET') headers['X-Todo-Request'] = '1';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(baseUrl + url, { method, headers, body: JSON.stringify(body) });
    const cookie = response.headers.get('set-cookie');
    return {
      status: response.status,
      cache: response.headers.get('cache-control'),
      cookie,
      session: cookie?.split(';', 1)[0],
      data: response.status === 204 ? undefined : await response.json(),
    };
  }

  assert.equal((await request('/tasks')).status, 401);
  assert.equal((await request('/tasks', { method: 'DELETE' })).status, 401);
  assert.equal((await request('/auth/register', {
    method: 'POST', body: { username: 'alice', password }, mutationHeader: false,
  })).status, 403);

  const shortPassword = await request('/auth/register', {
    method: 'POST', body: { username: 'alice', password: password.slice(0, -1) },
  });
  assert.equal(shortPassword.status, 400);
  assert.equal(shortPassword.data.error, 'Пароль должен содержать от 6 до 128 символов.');

  const alice = await request('/auth/register', { method: 'POST', body: { username: ' Alice ', password } });
  assert.equal(alice.status, 201);
  assert.equal(alice.cache, 'no-store');
  assert.equal(alice.data.username, 'alice');
  assert.match(alice.data.recoveryCode, /^(?:[0-9A-F]{8}-){3}[0-9A-F]{8}$/);
  assert.match(alice.cookie, /HttpOnly/);
  assert.match(alice.cookie, /SameSite=Strict/);
  assert.equal(/; Secure(?:;|$)/.test(alice.cookie), process.env.NODE_ENV === 'production');
  const tokenHash = hash(alice.session.split('=')[1]);
  assert.ok(db.prepare('SELECT 1 FROM sessions WHERE token_hash = ?').get(tokenHash));
  assert.equal(db.prepare('SELECT password_hash FROM users WHERE username = ?').get('alice').password_hash.length, 128);
  assert.equal((await request('/auth/register', { method: 'POST', body: { username: 'ALICE', password } })).status, 409);

  const bob = await request('/auth/register', { method: 'POST', body: { username: 'bob', password } });
  assert.equal(bob.status, 201);
  assert.deepEqual((await request('/tasks', { session: alice.session })).data, []);
  assert.deepEqual((await request('/tasks', { session: bob.session })).data, []);
  const task = await request('/tasks', { method: 'POST', session: alice.session, body: { text: ' Моя задача ', owner_id: 2 } });
  assert.equal(task.status, 201);
  assert.equal(task.data.text, 'Моя задача');
  assert.equal(task.data.priority, 'low');
  assert.equal(task.data.status, 'active');
  assert.equal(Object.hasOwn(task.data, 'owner_id'), false);
  const taskUrl = `/tasks/${task.data.id}`;

  assert.deepEqual((await request('/tasks', { session: bob.session })).data, []);
  assert.equal((await request(taskUrl, { method: 'PUT', session: bob.session, body: { status: 'done' } })).status, 404);
  assert.equal((await request(taskUrl, { method: 'DELETE', session: bob.session })).status, 404);
  assert.equal((await request(taskUrl, { method: 'DELETE', session: alice.session, mutationHeader: false })).status, 403);
  const updated = await request(taskUrl, { method: 'PUT', session: alice.session, body: { status: 'done', owner_id: 2 } });
  assert.deepEqual(updated.data, { ...task.data, status: 'done' });
  assert.equal((await request(taskUrl, { method: 'DELETE', session: alice.session })).status, 204);

  const assignScript = path.join(__dirname, '../assignLegacyTasks.js');
  execFileSync(process.execPath, [assignScript, 'alice'], { env: { ...process.env, DB_PATH: dbPath } });
  assert.deepEqual((await request('/tasks', { session: alice.session })).data, [legacyTask]);
  assert.deepEqual((await request('/tasks', { session: bob.session })).data, []);

  const badLogin = await request('/auth/login', { method: 'POST', body: { username: 'alice', password: 'a different password' } });
  const unknownLogin = await request('/auth/login', { method: 'POST', body: { username: 'unknown', password } });
  assert.equal(badLogin.status, 401);
  assert.deepEqual(unknownLogin, badLogin);

  const login = await request('/auth/login', { method: 'POST', session: alice.session, body: { username: 'alice', password } });
  assert.equal(login.status, 200);
  assert.notEqual(login.session, alice.session);
  assert.equal((await request('/auth/session', { session: alice.session })).status, 401);
  assert.deepEqual((await request('/auth/session', { session: login.session })).data, { username: 'alice' });
  assert.equal((await request('/auth/logout', { method: 'POST', session: login.session })).status, 204);
  assert.equal((await request('/tasks', { session: login.session })).status, 401);

  db.prepare('UPDATE sessions SET expires_at = 0 WHERE token_hash = ?').run(hash(bob.session.split('=')[1]));
  assert.equal((await request('/auth/session', { session: bob.session })).status, 401);

  db.prepare(`
    INSERT INTO users (username, password_hash, password_salt)
    SELECT 'preexisting-user', password_hash, password_salt FROM users WHERE username = 'alice'
  `).run();
  const existingLogin = await request('/auth/login', {
    method: 'POST', body: { username: 'preexisting-user', password },
  });
  assert.deepEqual(existingLogin.data, { username: 'preexisting-user' });
  const existingRecoveryCode = await request('/auth/recovery-code', {
    method: 'POST', session: existingLogin.session, body: { password },
  });
  assert.equal(existingRecoveryCode.status, 200);
  assert.match(existingRecoveryCode.data.recoveryCode, /^(?:[0-9A-F]{8}-){3}[0-9A-F]{8}$/);
});
