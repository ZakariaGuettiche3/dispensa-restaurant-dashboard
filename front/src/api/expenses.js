import { api } from './client.js';

export const expenseService = {
  list: (restaurantId) => api.get(`/expenses?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/expenses/${id}`),
  create: (data) => api.post('/expenses', data),
  update: (id, data) => api.put(`/expenses/${id}`, data),
  delete: (id) => api.delete(`/expenses/${id}`),
};

export const expenseRuleService = {
  list: (restaurantId) => api.get(`/expense-rules?restaurantId=${restaurantId}`),
  create: (data) => api.post('/expense-rules', data),
};

export const requestService = {
  list: (restaurantId) => api.get(`/requests?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/requests/${id}`),
  create: (data) => api.post('/requests', data),
  updateStatus: (id, status) => api.patch(`/requests/${id}/status`, { status }),
};

export const fileService = {
  list: (restaurantId) => api.get(`/files?restaurantId=${restaurantId}`),
  create: (data) => api.post('/files', data),
  get: (id) => api.get(`/files/${id}`),
  delete: (id) => api.delete(`/files/${id}`),
};

export const auditService = {
  list: (restaurantId) => api.get(`/audit?restaurantId=${restaurantId}`),
};
