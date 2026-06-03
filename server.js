const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3005;
const tasksFile = path.join(__dirname, "tasks.json");
const priorities = ["low", "medium", "high"];
const statuses = ["active", "done", "cancel"];

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

const loadTasks = () => {
  try {
    return JSON.parse(fs.readFileSync(tasksFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
};

const saveTasks = (tasks) => {
  fs.writeFileSync(tasksFile, JSON.stringify(tasks, null, 2), "utf8");
};

const getNextId = (tasks) =>
  tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;

app.get("/tasks", (req, res) => {
  res.json(loadTasks());
});

app.post("/tasks", (req, res) => {
  const { text, priority = "low", status = "active" } = req.body;
  if (!text || typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "Поле text обязательно." });
  }

  const tasks = loadTasks();
  const newTask = {
    id: getNextId(tasks),
    text: text.trim(),
    priority: priorities.includes(priority) ? priority : "low",
    status: statuses.includes(status) ? status : "active",
    date: new Date().toISOString(),
  };

  tasks.unshift(newTask);
  saveTasks(tasks);
  res.status(201).json(newTask);
});

app.put("/tasks/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Неверный id задачи." });
  }

  const tasks = loadTasks();
  const index = tasks.findIndex((task) => task.id === id);
  if (index === -1)
    return res.status(404).json({ error: "Задача не найдена." });

  const task = tasks[index];
  const { text, priority, status } = req.body;

  if (text !== undefined) {
    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Поле text должно быть строкой." });
    }
    task.text = text.trim();
  }

  if (priority !== undefined && priorities.includes(priority)) {
    task.priority = priority;
  }

  if (status !== undefined && statuses.includes(status)) {
    task.status = status;
  }

  tasks[index] = task;
  saveTasks(tasks);
  res.json(task);
});

app.delete("/tasks/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Неверный id задачи." });
  }

  const tasks = loadTasks();
  const filtered = tasks.filter((task) => task.id !== id);
  if (filtered.length === tasks.length)
    return res.status(404).json({ error: "Задача не найдена." });

  saveTasks(filtered);
  res.status(204).end();
});

app.use((req, res) => res.status(404).json({ error: "Маршрут не найден." }));

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
