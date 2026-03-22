import { create } from 'zustand';
import axios from 'axios';

function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

export const useGameStore = create((set, get) => ({
  game: null,
  roles: [],
  deliverables: [],
  events: [],
  log: [],
  currentTurn: null,
  remainingAp: 0,
  myRole: null,
  templates: [],

  fetchTemplates: async (token) => {
    const { data } = await axios.get('/api/games/templates', authHeaders(token));
    set({ templates: data });
  },

  fetchGame: async (id, token) => {
    const { data } = await axios.get(`/api/games/${id}`, authHeaders(token));
    set({ game: data.game, roles: data.roles, deliverables: data.deliverables, events: data.events });
  },

  fetchCurrentTurn: async (id, token) => {
    try {
      const { data } = await axios.get(`/api/games/${id}/turns/current`, authHeaders(token));
      set({ currentTurn: data.turn, remainingAp: data.remainingAp, myRole: data.role });
    } catch { set({ currentTurn: null }); }
  },

  fetchLog: async (id, token) => {
    const { data } = await axios.get(`/api/games/${id}/log`, authHeaders(token));
    set({ log: data });
  },

  submitAction: async (gameId, type, payload, token) => {
    const { data } = await axios.post(`/api/games/${gameId}/actions`, { type, payload }, authHeaders(token));
    return data;
  },

  respondToEvent: async (gameId, eventId, optionIndex, token) => {
    const { data } = await axios.post(
      `/api/games/${gameId}/events/${eventId}/respond`, { optionIndex }, authHeaders(token)
    );
    return data;
  },

  advanceTurn: async (gameId, token) => {
    const { data } = await axios.post(`/api/games/${gameId}/turns/advance`, {}, authHeaders(token));
    return data;
  },

  claimRole: async (gameId, roleId, token) => {
    const { data } = await axios.post(`/api/games/${gameId}/roles/${roleId}/claim`, {}, authHeaders(token));
    return data;
  },

  startGame: async (gameId, token) => {
    const { data } = await axios.post(`/api/games/${gameId}/start`, {}, authHeaders(token));
    return data;
  },

  createGame: async (name, template, token) => {
    const { data } = await axios.post('/api/games', { name, template }, authHeaders(token));
    return data;
  },

  listGames: async (token) => {
    const { data } = await axios.get('/api/games', authHeaders(token));
    return data;
  },

  applyWsUpdate: (msg) => {
    const { type } = msg;
    if (type === 'role_claimed') {
      set(s => ({
        roles: s.roles.map(r => r.id === msg.roleId ? { ...r, username: msg.username, player_id: msg.userId } : r)
      }));
    }
    if (type === 'game_started' || type === 'turn_resolved') {
      // refetch will happen in component
    }
    if (type === 'event_resolved') {
      set(s => ({
        events: s.events.map(e => e.id === msg.eventId ? { ...e, resolved_at: new Date().toISOString() } : e)
      }));
    }
  }
}));
