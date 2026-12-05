import { create } from 'zustand';
import { authService } from '../api/auth.js';

export const useAuthStore = create((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const res = await authService.login({ email, password });
      const { staff, accessToken } = res.data;
      set({ user: staff, token: accessToken, isAuthenticated: true, isLoading: false });
      return staff;
    } catch (err) {
      set({ isLoading: false, error: err.message });
      throw err;
    }
  },

  register: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const res = await authService.register(data);
      const { staff, accessToken } = res.data;
      set({ user: staff, token: accessToken, isAuthenticated: true, isLoading: false });
      return staff;
    } catch (err) {
      set({ isLoading: false, error: err.message });
      throw err;
    }
  },

  refresh: async () => {
    try {
      const res = await authService.refresh();
      set({ token: res.data.accessToken, error: null });
      return true;
    } catch (err) {
      set({
        isAuthenticated: false,
        user: null,
        token: null,
        error: err.message,
      });
      return false;
    }
  },

  logout: async () => {
    try {
      await authService.logout();
      set({ user: null, token: null, isAuthenticated: false, error: null });
    } catch (err) {
      set({ user: null, token: null, isAuthenticated: false, error: err.message });
      throw err;
    }
  },

  logoutAll: async () => {
    try {
      await authService.logoutAll();
      set({ user: null, token: null, isAuthenticated: false, error: null });
    } catch (err) {
      set({ user: null, token: null, isAuthenticated: false, error: err.message });
      throw err;
    }
  },

  me: async () => {
    try {
      const res = await authService.me();
      set({ user: res.data.staff, isAuthenticated: true, error: null });
      return res.data.staff;
    } catch (err) {
      set({ isAuthenticated: false, user: null, token: null });
      throw err;
    }
  },

  clearError: () => set({ error: null }),
}));
