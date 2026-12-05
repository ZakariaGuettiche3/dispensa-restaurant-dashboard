const API_BASE = '/api';
import { useAuthStore } from '../store/useAuthStore.js';

function getAuthToken() {
  return useAuthStore.getState().token;
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const token = getAuthToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const config = {
    ...options,
    headers,
    credentials: 'include',
  };

  if (!isFormData && options.body && typeof options.body !== 'string') {
    config.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, config);

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const error = new Error(errData.error || `Request failed: ${res.status}`);
    error.status = res.status;
    error.data = errData;
    throw error;
  }

  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  get: (path, headers = {}) => request(path, { method: 'GET', headers }),
  post: (path, body, headers = {}) =>
    request(path, { method: 'POST', headers, body }),
  put: (path, body, headers = {}) =>
    request(path, { method: 'PUT', headers, body }),
  patch: (path, body, headers = {}) =>
    request(path, { method: 'PATCH', headers, body }),
  delete: (path, headers = {}) => request(path, { method: 'DELETE', headers }),
};

export { getAuthToken as getToken };
