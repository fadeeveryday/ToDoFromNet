import axios from "axios";

const api = axios.create({ baseURL: '/tasks' });
const mutation = { headers: { 'X-Todo-Request': '1' } };
export const tasksApi = {
  async list() { return (await api.get('/')).data; },
  async create(task) { return (await api.post('/', task, mutation)).data; },
  async update(id, changes) { return (await api.put(`/${id}`, changes, mutation)).data; },
  async remove(id) { await api.delete(`/${id}`, mutation); },
};
