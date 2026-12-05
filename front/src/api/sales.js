import { api } from './client.js';

export const saleService = {
  list: (restaurantId) => api.get(`/sales?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/sales/${id}`),
  create: (data) => api.post('/sales', data),
  update: (id, data) => api.put(`/sales/${id}`, data),
  delete: (id) => api.delete(`/sales/${id}`),
};

export const saleLineService = {
  list: (saleId) => api.get(`/sales/${saleId}/lines`),
  create: (saleId, data) => api.post(`/sales/${saleId}/lines`, data),
};

export const paymentService = {
  list: (saleId) => (saleId ? api.get(`/payments?saleId=${saleId}`) : api.get('/payments')),
  create: (data) => api.post('/payments', data),
  get: (id) => api.get(`/payments/${id}`),
};

export const adjustmentService = {
  list: (restaurantId) => api.get(`/adjustments?restaurantId=${restaurantId}`),
  create: (data) => api.post('/adjustments', data),
};
