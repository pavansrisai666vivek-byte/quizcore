import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('quizcore_token'));
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('quizcore_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      localStorage.removeItem('quizcore_user');
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(token));

  const saveSession = (nextToken, nextUser) => {
    localStorage.setItem('quizcore_token', nextToken);
    localStorage.setItem('quizcore_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem('quizcore_token');
    localStorage.removeItem('quizcore_user');
    setToken(null);
    setUser(null);
  };

  const refreshMe = async () => {
    if (!localStorage.getItem('quizcore_token')) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data);
      localStorage.setItem('quizcore_user', JSON.stringify(res.data.data));
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token: jwtToken, user: loggedInUser } = res.data.data;
    saveSession(jwtToken, loggedInUser);
    return loggedInUser;
  };

  const register = async (name, email, password, confirmPassword) => {
    const res = await api.post('/auth/register', {
      name,
      email,
      password,
      confirmPassword
    });
    const { token: jwtToken, user: registeredUser } = res.data.data;
    saveSession(jwtToken, registeredUser);
    return registeredUser;
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, register, logout, refreshMe }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};
