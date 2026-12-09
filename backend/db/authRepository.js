const db = require('./database');

const insertUser = db.prepare(`
  INSERT INTO users (username, password_hash, password_salt)
  VALUES (?, ?, ?) ON CONFLICT(username) DO NOTHING RETURNING id, username
`);
const insertSession = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)');
const deleteExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
const deleteUserSessions = db.prepare('DELETE FROM sessions WHERE user_id = ?');
const currentPassword = db.prepare('SELECT 1 FROM users WHERE id = ? AND password_hash = ? AND password_salt = ?');
const storeRecoveryCode = db.prepare(`
  INSERT INTO password_recovery_codes (user_id, code_hash) VALUES (?, ?)
  ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash
`);
const consumeRecoveryCode = db.prepare('DELETE FROM password_recovery_codes WHERE user_id = ? AND code_hash = ?');
const updatePassword = db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?');

function inTransaction(action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function replaceSession(userId, { tokenHash, expiresAt, previousHash }) {
  deleteExpired.run(Date.now());
  if (previousHash) deleteSession.run(previousHash);
  insertSession.run(tokenHash, userId, expiresAt);
}

exports.findUser = (username) => db.prepare('SELECT * FROM users WHERE username = ?').get(username);

exports.register = (username, passwordHash, salt, session, recoveryHash) => inTransaction(() => {
  const user = insertUser.get(username, passwordHash, salt);
  if (user) {
    replaceSession(user.id, session);
    storeRecoveryCode.run(user.id, recoveryHash);
  }
  return user;
});

exports.startSession = (user, session) => inTransaction(() => {
  if (!currentPassword.get(user.id, user.password_hash, user.password_salt)) return false;
  replaceSession(user.id, session);
  return true;
});

exports.replaceRecoveryCode = (user, codeHash) => inTransaction(() => {
  if (!currentPassword.get(user.id, user.password_hash, user.password_salt)) return false;
  storeRecoveryCode.run(user.id, codeHash);
  return true;
});

exports.resetPassword = (userId, codeHash, passwordHash, salt) => inTransaction(() => {
  if (!consumeRecoveryCode.run(userId, codeHash).changes) return false;
  updatePassword.run(passwordHash, salt, userId);
  deleteUserSessions.run(userId);
  return true;
});

exports.findSessionUser = (tokenHash) => db.prepare(`
  SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id
  WHERE sessions.token_hash = ? AND sessions.expires_at > ?
`).get(tokenHash, Date.now());

exports.endSession = (tokenHash) => deleteSession.run(tokenHash);
