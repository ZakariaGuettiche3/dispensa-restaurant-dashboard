import { api } from './client.js';

export const stockService = {
  list: (restaurantId, ingredientId) => {
    const url = ingredientId
      ? `/stock-moves?restaurantId=${restaurantId}&ingredientId=${ingredientId}`
      : `/stock-moves?restaurantId=${restaurantId}`;
    return api.get(url);
  },
  get: (id) => api.get(`/stock-moves/${id}`),
  create: (data) => api.post('/stock-moves', data),
};
