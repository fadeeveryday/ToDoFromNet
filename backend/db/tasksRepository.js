const db = require('./database');

const taskColumns = 'id, text, priority, status, date';
const editableFields = ['text', 'priority', 'status'];
const find = (ownerId, id) => db.prepare(`SELECT ${taskColumns} FROM tasks WHERE owner_id = ? AND id = ?`).get(ownerId, id);

exports.list = (ownerId) => db.prepare(`SELECT ${taskColumns} FROM tasks WHERE owner_id = ? ORDER BY id DESC`).all(ownerId);
exports.create = (ownerId, task) => {
  const result = db.prepare('INSERT INTO tasks (owner_id, text, priority, status, date) VALUES (?, ?, ?, ?, ?)')
    .run(ownerId, task.text, task.priority, task.status, new Date().toISOString());
  return find(ownerId, result.lastInsertRowid);
};
exports.update = (ownerId, id, changes) => {
  const fields = editableFields.filter((field) => changes[field] !== undefined);
  if (!fields.length) return find(ownerId, id);
  return db.prepare(`UPDATE tasks SET ${fields.map((field) => `${field} = ?`).join(', ')}
    WHERE owner_id = ? AND id = ? RETURNING ${taskColumns}`)
    .get(...fields.map((field) => changes[field]), ownerId, id);
};
exports.remove = (ownerId, id) => db.prepare('DELETE FROM tasks WHERE owner_id = ? AND id = ?').run(ownerId, id).changes > 0;

exports.assignLegacyTasks = (ownerId) => db.prepare('UPDATE tasks SET owner_id = ? WHERE owner_id IS NULL').run(ownerId).changes;
