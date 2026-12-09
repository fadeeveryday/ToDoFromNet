import { authApi } from "./api/auth.js";

export default {
  template: "#recovery-settings-template",
  props: { initialCode: { type: String, default: "" } },
  emits: ["close", "session-expired"],
  data() {
    return {
      code: this.initialCode,
      password: "",
      pending: false,
      error: "",
    };
  },
  mounted() {
    this.$refs.heading.focus();
  },
  methods: {
    async generateCode() {
      if (this.pending) return;
      this.pending = true;
      this.error = "";
      try {
        const { recoveryCode } = await authApi.recoveryCode(this.password);
        this.code = recoveryCode;
        this.password = "";
        await this.$nextTick();
        this.$refs.heading?.focus();
      } catch (error) {
        if (error.response?.status === 401) {
          this.$emit("session-expired");
        } else {
          this.error = error.response?.data?.error || "Не удалось выпустить код. Попробуйте ещё раз.";
        }
      } finally {
        this.pending = false;
      }
    },
  },
};
