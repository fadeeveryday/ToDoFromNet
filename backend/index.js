const express = require('express');
const path = require('path');
const session = require('./auth/session');
const app = express();
app.use(['/auth', '/tasks'], (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.json());
app.use('/auth', session.requireMutationHeader, require('./routes/auth'));
app.use('/tasks', session.requireUser, session.requireMutationHeader, require('./routes/tasks'));
app.use(express.static(path.join(__dirname, '../dist')));
app.use((req, res) => res.status(404).json({ error: 'Маршрут не найден.' }));
app.use((error, req, res, next) => {
  if (error.status === 400) return res.status(400).json({ error: 'Некорректный JSON.' });
  if (error.status === 413) return res.status(413).json({ error: 'Слишком большой запрос.' });
  console.error(error);
  res.status(500).json({ error: 'Ошибка сервера.' });
});
if (require.main === module) {
  const port = process.env.PORT || 3005;
  app.listen(port, () => console.log(`Server is running on port ${port}`));
}

module.exports = app;
