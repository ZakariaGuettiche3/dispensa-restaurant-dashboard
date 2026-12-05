import { api } from './client.js';

export const supplierService = {
  list: (restaurantId) => api.get(`/suppliers?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/suppliers/${id}`),
  create: (data) => api.post('/suppliers', data),
  update: (id, data) => api.put(`/suppliers/${id}`, data),
  delete: (id) => api.delete(`/suppliers/${id}`),
};

export const quoteService = {
  list: (restaurantId) => api.get(`/quotes?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/quotes/${id}`),
  create: (data) => api.post('/quotes', data),
  update: (id, data) => api.put(`/quotes/${id}`, data),
  delete: (id) => api.delete(`/quotes/${id}`),
};

export const purchaseOrderService = {
  list: (restaurantId) => api.get(`/purchase-orders?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/purchase-orders/${id}`),
  create: (data) => api.post('/purchase-orders', data),
  update: (id, data) => api.put(`/purchase-orders/${id}`, data),
  delete: (id) => api.delete(`/purchase-orders/${id}`),
};

export const receiptService = {
  list: (restaurantId) => api.get(`/receipts?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/receipts/${id}`),
  create: (data) => api.post('/receipts', data),
  delete: (id) => api.delete(`/receipts/${id}`),
};
