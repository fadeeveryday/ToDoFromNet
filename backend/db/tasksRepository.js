const db = require('./database');

exports.list = () => db.prepare('SELECT * FROM tasks ORDER BY id DESC').all();
exports.find = (id) => db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
exports.create = (task) => {
  const result = db.prepare('INSERT INTO tasks (text, priority, status, date) VALUES (?, ?, ?, ?)')
    .run(task.text, task.priority, task.status, new Date().toISOString());
  return exports.find(result.lastInsertRowid);
};
exports.update = (id, changes) => {
  const fields = Object.keys(changes);
  if (fields.length) {
    db.prepare(`UPDATE tasks SET ${fields.map((field) => `${field} = ?`).join(', ')} WHERE id = ?`)
      .run(...fields.map((field) => changes[field]), id);
  }
  return exports.find(id);
};
exports.remove = (id) => db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0;
