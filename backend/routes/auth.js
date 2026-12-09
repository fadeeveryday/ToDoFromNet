const express = require('express');
const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const auth = require('../db/authRepository');
const session = require('../auth/session');

const router = express.Router();
const derive = promisify(scrypt);
const dummySalt = randomBytes(16).toString('hex');
const dummyHash = Buffer.alloc(64);
const passwordKey = (password, salt) => derive(password, salt, dummyHash.length, {
  N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024,
});

async function passwordMatches(user, password) {
  const key = await passwordKey(password, user?.password_salt ?? dummySalt);
  const expected = user ? Buffer.from(user.password_hash, 'hex') : dummyHash;
  return timingSafeEqual(key, expected) && !!user;
}

const hashRecoveryCode = (code) => createHash('sha256').update(code).digest('hex');

function createRecoveryCode() {
  const code = randomBytes(16).toString('hex');
  return {
    displayed: code.toUpperCase().match(/.{8}/g).join('-'),
    hash: hashRecoveryCode(code),
  };
}

const attemptWindow = 10 * 60 * 1000;
const attempts = new Map();
let activeChecks = 0;
setInterval(() => {
  const now = Date.now();
  for (const [ip, attempt] of attempts) {
    if (attempt.until <= now) attempts.delete(ip);
  }
}, attemptWindow).unref();

function credentialsRoute(handler) {
  return (req, res, next) => {
    const rawUsername = req.user?.username ?? req.body?.username;
    const username = typeof rawUsername === 'string' ? rawUsername.trim().toLowerCase() : '';
    const password = req.body?.password;
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username)) {
      return res.status(400).json({ error: 'Логин должен содержать 3–32 латинские буквы, цифры или символы . _ - и начинаться с буквы или цифры.' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Пароль должен содержать от 6 до 128 символов.' });
    }

    const now = Date.now();
    const previousAttempt = attempts.get(req.ip);
    const attempt = previousAttempt?.until > now ? previousAttempt : { count: 0, until: now + attemptWindow };
    if (attempt.count >= 10 || activeChecks >= 4) {
      const retryAfter = attempt.count >= 10 ? Math.ceil((attempt.until - now) / 1000) : 1;
      return res.set('Retry-After', String(retryAfter)).status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
    }

    attempt.count += 1;
    attempts.set(req.ip, attempt);
    activeChecks += 1;
    handler(req, res, username, password).catch(next).finally(() => { activeChecks -= 1; });
  };
}

router.post('/register', credentialsRoute(async (req, res, username, password) => {
  const salt = randomBytes(16).toString('hex');
  const key = await passwordKey(password, salt);
  const issued = session.create(req);
  const recoveryCode = createRecoveryCode();
  const user = auth.register(username, key.toString('hex'), salt, issued, recoveryCode.hash);
  if (!user) return res.status(409).json({ error: 'Этот логин уже занят.' });
  session.send(req, res, issued);
  res.status(201).json({ username: user.username, recoveryCode: recoveryCode.displayed });
}));

router.post('/login', credentialsRoute(async (req, res, username, password) => {
  const user = auth.findUser(username);
  const issued = session.create(req);
  if (!await passwordMatches(user, password) || !auth.startSession(user, issued)) {
    return res.status(401).json({ error: 'Неверный логин или пароль.' });
  }
  session.send(req, res, issued);
  res.json({ username: user.username });
}));

router.post('/recovery-code', session.requireUser, credentialsRoute(async (req, res, username, password) => {
  const user = auth.findUser(username);
  const recoveryCode = createRecoveryCode();
  if (!await passwordMatches(user, password) || !auth.replaceRecoveryCode(user, recoveryCode.hash)) {
    return res.status(400).json({ error: 'Неверный текущий пароль.' });
  }
  res.json({ recoveryCode: recoveryCode.displayed });
}));

router.post('/reset-password', credentialsRoute(async (req, res, username, password) => {
  const input = req.body?.recoveryCode;
  const code = typeof input === 'string' && input.length <= 64 ? input.replace(/[\s-]/g, '').toLowerCase() : '';
  if (!/^[a-f0-9]{32}$/.test(code)) {
    return res.status(400).json({ error: 'Введите код восстановления из 32 букв и цифр.' });
  }

  const user = auth.findUser(username);
  const salt = randomBytes(16).toString('hex');
  const key = await passwordKey(password, salt);
  if (!user || !auth.resetPassword(user.id, hashRecoveryCode(code), key.toString('hex'), salt)) {
    return res.status(400).json({ error: 'Логин или код восстановления неверен.' });
  }
  res.status(204).end();
}));

router.get('/session', session.requireUser, (req, res) => res.json({ username: req.user.username }));
router.post('/logout', (req, res) => {
  session.clear(req, res);
  res.status(204).end();
});

module.exports = router;
