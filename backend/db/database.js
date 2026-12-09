const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const dbPath = process.env.DB_PATH || path.join(root, 'data', 'tasks.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;');
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS password_recovery_codes (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      text TEXT NOT NULL CHECK (length(trim(text)) > 0),
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
      status TEXT NOT NULL CHECK (status IN ('active', 'done', 'cancel')),
      date TEXT NOT NULL
    );
  `);
  const migration = db.prepare('SELECT 1 FROM migrations WHERE name = ?');
  const recordMigration = db.prepare('INSERT INTO migrations (name) VALUES (?)');

  if (!migration.get('import-json')) {
    const file = path.join(root, 'tasks.json');
    const tasks = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
    if (!Array.isArray(tasks)) throw new Error('tasks.json должен содержать массив задач');
    const insert = db.prepare('INSERT INTO tasks (id, text, priority, status, date) VALUES (?, ?, ?, ?, ?)');
    for (const task of tasks) insert.run(task.id, task.text, task.priority, task.status, task.date);
    recordMigration.run('import-json');
  }
  if (!migration.get('task-owners')) {
    db.exec(`
      ALTER TABLE tasks ADD COLUMN owner_id INTEGER REFERENCES users(id);
      CREATE INDEX tasks_owner ON tasks(owner_id, id);
    `);
    recordMigration.run('task-owners');
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}
module.exports = db;
