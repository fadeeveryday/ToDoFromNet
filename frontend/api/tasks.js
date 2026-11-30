import axios from "axios";

const api = axios.create({ baseURL: '/tasks' });
export const tasksApi = {
  async list() { return (await api.get('/')).data; },
  async create(task) { return (await api.post('/', task)).data; },
  async update(id, changes) { return (await api.put(`/${id}`, changes)).data; },
  async remove(id) { await api.delete(`/${id}`); },
};
