import { api } from './client.js';

export const productService = {
  list: (restaurantId) => api.get(`/products?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/products/${id}`),
  create: (data) => api.post('/products', data),
  update: (id, data) => api.put(`/products/${id}`, data),
  delete: (id) => api.delete(`/products/${id}`),
};

export const recipeService = {
  list: (productId) => api.get(`/recipes?productId=${productId}`),
  create: (data) => api.post('/recipes', data),
  delete: (id) => api.delete(`/recipes/${id}`),
  addUsage: (recipeId, data) => api.post(`/recipes/${recipeId}/usage`, data),
  deleteUsage: (id) => api.delete(`/usage/${id}`),
  listUsage: (recipeId) => api.get(`/recipes/${recipeId}/usage`),
};
