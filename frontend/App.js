import { createApp } from "vue/dist/vue.esm-bundler.js";
import { authApi } from "./api/auth.js";
import { tasksApi } from "./api/tasks.js";
import RecoverySettings from "./RecoverySettings.js";

const normalizeTask = (task) => ({
  ...task,
  date: new Date(task.date),
});

const authForms = {
  login: { title: "Вход", submit: "Войти", passwordLabel: "Пароль" },
  register: { title: "Регистрация", submit: "Создать аккаунт", passwordLabel: "Пароль" },
  reset: { title: "Восстановление пароля", submit: "Сменить пароль", passwordLabel: "Новый пароль" },
};

createApp({
  components: { RecoverySettings },
  data() {
    return {
      user: null,
      checkingSession: true,
      authMode: "login",
      credentials: { username: "", password: "" },
      recoveryInput: "",
      passwordConfirmation: "",
      recoverySettingsOpen: false,
      registrationRecoveryCode: "",
      authPending: false,
      authError: "",
      authSuccess: "",
      tasks: [],
      tasksLoading: false,
      listError: "",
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
    this.restoreSession();
  },

  methods: {
    async restoreSession() {
      try {
        this.user = await authApi.session();
        await this.fetchTasks();
      } catch (error) {
        if (error.response?.status !== 401) {
          this.authError = "Не удалось проверить сессию. Проверьте подключение к серверу.";
        }
      } finally {
        this.checkingSession = false;
      }
    },

    switchAuthMode(mode) {
      this.authMode = mode;
      this.credentials.password = "";
      this.recoveryInput = "";
      this.passwordConfirmation = "";
      this.authError = "";
      this.authSuccess = "";
    },

    async submitAuth() {
      if (this.authPending) return;
      this.authError = "";
      if (this.authMode === "reset" && this.credentials.password !== this.passwordConfirmation) {
        this.authError = "Пароли не совпадают.";
        return;
      }
      this.authPending = true;
      try {
        if (this.authMode === "reset") {
          await authApi.resetPassword({ ...this.credentials, recoveryCode: this.recoveryInput });
          this.switchAuthMode("login");
          this.authSuccess = "Пароль изменён. Войдите с новым паролем.";
          return;
        }

        const { username, recoveryCode } = await authApi[this.authMode](this.credentials);
        this.user = { username };
        if (recoveryCode) {
          this.registrationRecoveryCode = recoveryCode;
          this.recoverySettingsOpen = true;
        }
        this.credentials = { username: "", password: "" };
        await this.fetchTasks();
      } catch (error) {
        this.authError = error.response?.data?.error || "Не удалось выполнить запрос. Попробуйте ещё раз.";
      } finally {
        this.authPending = false;
      }
    },

    async logout() {
      if (this.authPending) return;
      this.authPending = true;
      this.listError = "";
      try {
        await authApi.logout();
        this.clearSession();
      } catch (error) {
        this.listError = "Не удалось выйти из аккаунта. Попробуйте ещё раз.";
      } finally {
        this.authPending = false;
      }
    },

    closeRecoverySettings() {
      this.recoverySettingsOpen = false;
      this.registrationRecoveryCode = "";
    },

    clearSession(message = "") {
      this.user = null;
      this.tasks = [];
      this.tasksLoading = false;
      this.addingTask = false;
      this.newTask = { text: "", priority: "low", status: "active" };
      this.priorityFilter = "any";
      this.activeFilter = false;
      this.cancelFilter = false;
      this.doneFilter = false;
      this.dateSort = "up";
      this.prioritySort = "up";
      this.taskError = "";
      this.listError = "";
      this.closeRecoverySettings();
      this.switchAuthMode("login");
      this.authError = message;
    },

    handleTaskError(error, user, message, field = "listError") {
      if (this.user !== user) return;
      if (error.response?.status === 401) {
        this.clearSession("Сессия завершилась. Войдите снова.");
      } else {
        this[field] = message;
      }
    },

    async fetchTasks() {
      const user = this.user;
      this.tasksLoading = true;
      this.listError = "";
      try {
        const tasks = await tasksApi.list();
        if (this.user === user) this.tasks = tasks.map(normalizeTask);
      } catch (error) {
        this.handleTaskError(error, user, "Не удалось загрузить список задач.");
      } finally {
        if (this.user === user) this.tasksLoading = false;
      }
    },

    async addNewTask() {
      if (!this.user || this.addingTask || this.tasksLoading) return;
      if (this.newTask.text.trim() === "") {
        this.taskError = "Введите текст задачи.";
        return;
      }

      this.taskError = "";
      this.addingTask = true;
      const user = this.user;
      try {
        const createdTask = await tasksApi.create({
          text: this.newTask.text,
          priority: this.newTask.priority,
          status: this.newTask.status,
        });
        if (this.user !== user) return;
        this.tasks.unshift(normalizeTask(createdTask));
        this.newTask.text = "";
        this.newTask.priority = "low";
      } catch (error) {
        this.handleTaskError(error, user, "Не удалось добавить задачу.", "taskError");
      } finally {
        if (this.user === user) this.addingTask = false;
      }
    },

    async deleteTask(id) {
      const user = this.user;
      try {
        await tasksApi.remove(id);
        if (this.user === user) this.tasks = this.tasks.filter((task) => task.id !== id);
      } catch (error) {
        this.handleTaskError(error, user, "Не удалось удалить задачу.");
      }
    },

    async updateTaskStatus(id, status) {
      const user = this.user;
      try {
        const updatedTask = await tasksApi.update(id, { status });
        if (this.user === user) {
          this.tasks = this.tasks.map((task) => task.id === id ? normalizeTask(updatedTask) : task);
        }
      } catch (error) {
        this.handleTaskError(error, user, "Не удалось изменить статус задачи.");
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
    authForm() {
      return authForms[this.authMode];
    },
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
