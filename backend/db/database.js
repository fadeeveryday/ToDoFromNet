const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const dbPath = process.env.DB_PATH || path.join(root, 'data', 'tasks.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL CHECK (length(trim(text)) > 0),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL CHECK (status IN ('active', 'done', 'cancel')),
  date TEXT NOT NULL
);`);

if (!db.prepare('SELECT 1 FROM migrations WHERE name = ?').get('import-json')) {
  const file = path.join(root, 'tasks.json');
  const tasks = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  if (!Array.isArray(tasks)) throw new Error('tasks.json должен содержать массив задач');
  db.exec('BEGIN');
  try {
    const insert = db.prepare('INSERT INTO tasks (id, text, priority, status, date) VALUES (?, ?, ?, ?, ?)');
    for (const task of tasks) insert.run(task.id, task.text, task.priority, task.status, task.date);
    db.prepare('INSERT INTO migrations (name) VALUES (?)').run('import-json');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
module.exports = db;
