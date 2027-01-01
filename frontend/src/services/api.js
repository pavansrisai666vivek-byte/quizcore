import axios from 'axios';

const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

const API_BASE_URL =
  import.meta.env.VITE_API_URL || (isLocalhost ? '/api' : 'http://localhost:5000/api');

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
  if (err?.response?.data?.message) {
    return err.response.data.message;
  }
  if (err?.code === 'ERR_NETWORK' || err?.message === 'Network Error') {
    if (!isLocalhost && !import.meta.env.VITE_API_URL) {
      return 'Backend API is not connected on this Vercel deployment yet. Open http://localhost:5173 for local use, or set VITE_API_URL in Vercel to your hosted backend URL.';
    }
    return 'Cannot reach the QuizCore backend server. Make sure the backend is running on http://localhost:5000.';
  }
  return err?.message || fallback;
};

export default api;
