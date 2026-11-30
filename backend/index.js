const express = require('express');
const path = require('path');
const app = express();
app.use(express.json());
app.use('/tasks', require('./routes/tasks'));
app.use(express.static(path.join(__dirname, '../dist')));
app.use((req, res) => res.status(404).json({ error: 'Маршрут не найден.' }));
app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status === 400 ? 400 : 500).json({ error: error.status === 400 ? 'Некорректный JSON.' : 'Ошибка сервера.' });
});
app.listen(process.env.PORT || 3005, () => console.log(`Server is running on port ${process.env.PORT || 3005}`));
