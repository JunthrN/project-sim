import { create } from 'zustand';
import axios from 'axios';

const TOKEN_KEY = 'ps_token';

function parseJwt(token) {
  try { return JSON.parse(atob(token.split('.')[1])); } catch { return null; }
}

export const useAuthStore = create((set) => ({
  token: localStorage.getItem(TOKEN_KEY),
  user: parseJwt(localStorage.getItem(TOKEN_KEY)),

  login: async (email, password) => {
    const { data } = await axios.post('/api/auth/login', { email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    set({ token: data.token, user: data.user });
    return data;
  },

  register: async (username, email, password) => {
    const { data } = await axios.post('/api/auth/register', { username, email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    set({ token: data.token, user: data.user });
    return data;
  },

  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    set({ token: null, user: null });
  },
}));
