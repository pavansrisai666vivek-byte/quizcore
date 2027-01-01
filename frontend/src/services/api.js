import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Attach JWT Bearer token to every outgoing request if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('quizcore_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Normalize API errors for UI components
export const getErrorMessage = (err, fallback = 'Request failed.') => {
  if (err?.response?.data?.errors && Array.isArray(err.response.data.errors)) {
    return `${err.response.data.message} (${err.response.data.errors.join(' | ')})`;
  }
  return err?.response?.data?.message || err?.message || fallback;
};

export default api;
