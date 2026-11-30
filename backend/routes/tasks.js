const express = require('express');
const tasks = require('../db/tasksRepository');
const router = express.Router();
const priorities = ['low', 'medium', 'high'];
const statuses = ['active', 'done', 'cancel'];

function validate(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Ожидается объект задачи.';
  if ((!partial || body.text !== undefined) && (typeof body.text !== 'string' || !body.text.trim())) return 'Введите текст задачи.';
  if (body.priority !== undefined && !priorities.includes(body.priority)) return 'Неверный приоритет.';
  if (body.status !== undefined && !statuses.includes(body.status)) return 'Неверный статус.';
  return null;
}
function taskId(req, res, next) {
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) return res.status(400).json({ error: 'Неверный id задачи.' });
  req.taskId = Number(req.params.id);
  next();
}
router.get('/', (req, res) => res.json(tasks.list()));
router.post('/', (req, res) => {
  const error = validate(req.body);
  if (error) return res.status(400).json({ error });
  res.status(201).json(tasks.create({ text: req.body.text.trim(), priority: req.body.priority ?? 'low', status: req.body.status ?? 'active' }));
});
router.put('/:id', taskId, (req, res) => {
  const error = validate(req.body, true);
  if (error) return res.status(400).json({ error });
  if (!tasks.find(req.taskId)) return res.status(404).json({ error: 'Задача не найдена.' });
  const changes = {};
  for (const field of ['text', 'priority', 'status']) if (req.body[field] !== undefined) changes[field] = field === 'text' ? req.body[field].trim() : req.body[field];
  res.json(tasks.update(req.taskId, changes));
});
router.delete('/:id', taskId, (req, res) => {
  if (!tasks.remove(req.taskId)) return res.status(404).json({ error: 'Задача не найдена.' });
  res.status(204).end();
});
module.exports = router;
