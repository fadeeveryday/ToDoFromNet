import axios from "axios";

const api = axios.create({ baseURL: "/auth" });
const mutation = { headers: { "X-Todo-Request": "1" } };

export const authApi = {
  async session() { return (await api.get("/session")).data; },
  async login(credentials) { return (await api.post("/login", credentials, mutation)).data; },
  async register(credentials) { return (await api.post("/register", credentials, mutation)).data; },
  async recoveryCode(password) { return (await api.post("/recovery-code", { password }, mutation)).data; },
  async resetPassword(credentials) { await api.post("/reset-password", credentials, mutation); },
  async logout() { await api.post("/logout", null, mutation); },
};
