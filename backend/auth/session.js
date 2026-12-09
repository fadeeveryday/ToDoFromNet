const { createHash, randomBytes } = require('node:crypto');
const auth = require('../db/authRepository');

const lifetime = 7 * 24 * 60 * 60 * 1000;
const cookieName = 'todo_session';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const cookieOptions = (req) => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: req.secure || process.env.NODE_ENV === 'production',
  path: '/',
});

function requestTokenHash(req) {
  const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  const token = cookie?.slice(cookieName.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hashToken(token) : null;
}

exports.create = (req) => {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: Date.now() + lifetime,
    previousHash: requestTokenHash(req),
  };
};

exports.send = (req, res, session) => {
  res.cookie(cookieName, session.token, { ...cookieOptions(req), maxAge: lifetime });
};

exports.clear = (req, res) => {
  const hash = requestTokenHash(req);
  if (hash) auth.endSession(hash);
  res.clearCookie(cookieName, cookieOptions(req));
};

exports.requireUser = (req, res, next) => {
  const hash = requestTokenHash(req);
  req.user = hash ? auth.findSessionUser(hash) : null;
  if (!req.user) return res.status(401).json({ error: 'Войдите в аккаунт.' });
  next();
};

exports.requireMutationHeader = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.get('X-Todo-Request') === '1') return next();
  res.status(403).json({ error: 'Запрос не прошёл проверку.' });
};
