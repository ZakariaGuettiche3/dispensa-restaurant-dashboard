import { api } from './client.js';

export const staffService = {
  list: (restaurantId) => api.get(`/staff?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/staff/${id}`),
  create: (data) => api.post('/staff', data),
  update: (id, data) => api.put(`/staff/${id}`, data),
  delete: (id) => api.delete(`/staff/${id}`),
};
