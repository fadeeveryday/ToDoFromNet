import { createApp } from "vue/dist/vue.esm-bundler.js";
import { tasksApi } from "./api/tasks.js";

const normalizeTask = (task) => ({
  ...task,
  date: new Date(task.date),
});

createApp({
  data() {
    return {
      tasks: [],
      taskError: "",
      addingTask: false,
      newTask: {
        text: "",
        priority: "low",
        status: "active",
      },
      priorityStatus: {
        low: "Низкий",
        medium: "Средний",
        high: "Высокий",
      },
      priorityFilter: "any",
      activeFilter: false,
      cancelFilter: false,
      doneFilter: false,
      dateSort: "up",
      prioritySort: "up",
    };
  },

  mounted() {
    this.fetchTasks();
  },

  methods: {
    async fetchTasks() {
      try {
        const tasks = await tasksApi.list();
        this.tasks = tasks.map(normalizeTask);
      } catch (error) {
        console.error(error);
      }
    },

    async addNewTask() {
      if (this.addingTask) return;
      if (this.newTask.text.trim() === "") {
        this.taskError = "Введите текст задачи.";
        return;
      }

      this.taskError = "";
      this.addingTask = true;
      try {
        const createdTask = await tasksApi.create({
          text: this.newTask.text,
          priority: this.newTask.priority,
          status: this.newTask.status,
        });
        this.tasks.unshift({
          ...createdTask,
          date: new Date(createdTask.date),
        });
        this.newTask.text = "";
        this.newTask.priority = "low";
      } catch (error) {
        console.error(error);
        this.taskError = "Не удалось добавить задачу. Проверьте, что сервер запущен командой npm start.";
      } finally {
        this.addingTask = false;
      }
    },

    async deleteTask(id) {
      try {
        await tasksApi.remove(id);
        this.tasks = this.tasks.filter((task) => task.id !== id);
      } catch (error) {
        console.error(error);
      }
    },

    async updateTaskStatus(id, status) {
      try {
        const updatedTask = await tasksApi.update(id, { status });
        this.tasks = this.tasks.map((task) =>
          task.id === id
            ? { ...updatedTask, date: new Date(updatedTask.date) }
            : task,
        );
      } catch (error) {
        console.error(error);
      }
    },

    doneTask(id) {
      const task = this.tasks.find((task) => task.id === id);
      if (!task) return;
      const nextStatus = task.status === "cancel" ? "active" : "done";
      this.updateTaskStatus(id, nextStatus);
    },

    cancelTask(id) {
      const task = this.tasks.find((task) => task.id === id);
      if (!task) return;
      const nextStatus = task.status === "done" ? "active" : "cancel";
      this.updateTaskStatus(id, nextStatus);
    },
  },

  computed: {
    filteredByPriority() {
      if (this.priorityFilter === "any") {
        return this.tasks;
      }
      return this.tasks.filter((task) => task.priority === this.priorityFilter);
    },
    filteredByStatus() {
      if (!this.activeFilter && !this.cancelFilter && !this.doneFilter) {
        return this.filteredByPriority;
      }
      return this.filteredByPriority.filter(
        (task) =>
          (this.activeFilter && task.status === "active") ||
          (this.cancelFilter && task.status === "cancel") ||
          (this.doneFilter && task.status === "done"),
      );
    },
    sortedTasks() {
      const priorityOrder = { high: 1, medium: 2, low: 3 };
      return [...this.filteredByStatus].sort((a, b) => {
        const priorityDiff =
          priorityOrder[a.priority] - priorityOrder[b.priority];
        if (priorityDiff !== 0) {
          return this.prioritySort === "up" ? priorityDiff : -priorityDiff;
        }
        return this.dateSort === "up" ? a.date - b.date : b.date - a.date;
      });
    },
  },
}).mount("#app");
