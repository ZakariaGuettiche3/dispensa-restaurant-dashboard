import { api } from './client.js';

export const restaurantService = {
  list: () => api.get('/restaurants'),
  get: (id) => api.get(`/restaurants/${id}`),
  create: (data) => api.post('/restaurants', data),
};
