const API_URL = "http://localhost:3005";

const normalizeTask = (task) => ({
  ...task,
  date: new Date(task.date),
});

Vue.createApp({
  data() {
    return {
      tasks: [],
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
        const response = await fetch(`${API_URL}/tasks`);
        if (!response.ok) {
          throw new Error("Не удалось загрузить задачи");
        }
        const tasks = await response.json();
        this.tasks = tasks.map(normalizeTask);
      } catch (error) {
        console.error(error);
      }
    },

    async addNewTask() {
      if (this.newTask.text.trim() === "") {
        return;
      }

      try {
        const response = await fetch(`${API_URL}/tasks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: this.newTask.text,
            priority: this.newTask.priority,
            status: this.newTask.status,
          }),
        });

        if (!response.ok) {
          throw new Error("Не удалось создать задачу");
        }

        const createdTask = await response.json();
        this.tasks.unshift({
          ...createdTask,
          date: new Date(createdTask.date),
        });
        this.newTask.text = "";
        this.newTask.priority = "low";
      } catch (error) {
        console.error(error);
      }
    },

    async deleteTask(id) {
      try {
        const response = await fetch(`${API_URL}/tasks/${id}`, {
          method: "DELETE",
        });
        if (!response.ok && response.status !== 204) {
          throw new Error("Не удалось удалить задачу");
        }
        this.tasks = this.tasks.filter((task) => task.id !== id);
      } catch (error) {
        console.error(error);
      }
    },

    async updateTaskStatus(id, status) {
      try {
        const response = await fetch(`${API_URL}/tasks/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (!response.ok) {
          throw new Error("Не удалось обновить задачу");
        }
        const updatedTask = await response.json();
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
