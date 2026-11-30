# ToDoFromNet

Приложение для задач на Vue, Express и SQLite. Требуется Node.js 22.13+.

## Запуск для разработки

```bash
npm install
npm run dev
```

Откройте адрес Vite из терминала (обычно http://localhost:5173). Vite пересылает запросы `/tasks` на Express по адресу localhost:3005. Оба сервера можно запустить отдельно командами `npm run dev:frontend` и `npm run dev:backend`.

## Сборка и запуск

```bash
npm run build
npm start
```

Express раздаёт собранный frontend на http://localhost:3005. База хранится в `data/tasks.sqlite`, создаётся при первом запуске и не входит в Git. При первом запуске существующий `tasks.json` импортируется один раз.

## Структура

- `frontend/` — Vue, Axios, стили и конфигурация Vite.
- `backend/` — Express, маршруты и работа с SQLite.
- `dist/` — результат сборки frontend.
