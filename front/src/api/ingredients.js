import { api } from './client.js';

export const ingredientService = {
  list: (restaurantId) => api.get(`/ingredients?restaurantId=${restaurantId}`),
  get: (id) => api.get(`/ingredients/${id}`),
  create: (data) => api.post('/ingredients', data),
  update: (id, data) => api.put(`/ingredients/${id}`, data),
  delete: (id) => api.delete(`/ingredients/${id}`),
};
