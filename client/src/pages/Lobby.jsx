import { useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { useGameSocket } from '../hooks/useGameSocket';

export default function Lobby() {
  const { id } = useParams();
  const { token, user } = useAuthStore();
  const { game, roles, fetchGame, claimRole, startGame, applyWsUpdate } = useGameStore();
  const nav = useNavigate();

  const refresh = useCallback(() => fetchGame(id, token), [id, token]);

  useEffect(() => { refresh(); }, [id, token]);

  const onWs = useCallback((msg) => {
    applyWsUpdate(msg);
    if (msg.type === 'role_claimed') refresh();
    if (msg.type === 'game_started') nav(`/game/${id}`);
  }, [id, nav, refresh]);

  useGameSocket(id, token, onWs);

  if (!game) return <div className="min-h-screen bg-gray-950 flex items-center justify-center text-gray-400">Loading...</div>;

  const isGm = game.gm_id === user?.id;
  const myRole = roles.find(r => r.player_id === user?.id);
  const unclaimedRoles = roles.filter(r => !r.player_id && !r.is_gm_role);
  const claimedRoles = roles.filter(r => r.player_id);

  const handleClaim = async (roleId) => {
    try { await claimRole(id, roleId, token); await refresh(); }
    catch (e) { alert(e.response?.data?.error || 'Failed to claim role'); }
  };

  const handleStart = async () => {
    try { await startGame(id, token); nav(`/game/${id}`); }
    catch (e) { alert(e.response?.data?.error || 'Failed to start'); }
  };

  const DEPT_COLOR = {
    'Executive': 'bg-purple-900 text-purple-300',
    'Technology': 'bg-blue-900 text-blue-300',
    'Marketing': 'bg-pink-900 text-pink-300',
    'Stakeholders': 'bg-gray-800 text-gray-300',
    'Management': 'bg-indigo-900 text-indigo-300',
    'Construction': 'bg-amber-900 text-amber-300',
    'Regulatory': 'bg-red-900 text-red-300',
    'Operations': 'bg-teal-900 text-teal-300',
    'Commercial': 'bg-green-900 text-green-300',
  };

  const deptClass = (dept) => DEPT_COLOR[dept] || 'bg-gray-800 text-gray-300';

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold">{game.name}</h1>
            <p className="text-gray-400 text-sm mt-1 capitalize">
              {game.template} · ${(game.budget_total / 1000).toFixed(0)}k · {game.timeline_turns} turns
            </p>
          </div>
          {isGm && (
            <button onClick={handleStart}
              className="bg-green-600 hover:bg-green-500 px-5 py-2 rounded-lg text-sm font-semibold transition">
              Start Game →
            </button>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Available Roles</h2>
            <div className="space-y-2">
              {unclaimedRoles.map(r => (
                <div key={r.id} className="bg-gray-900 border border-gray-700 rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm">{r.title}</p>
                    <p className="text-xs mt-1">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${deptClass(r.department)}`}>{r.department}</span>
                      <span className="text-gray-500 ml-2">{r.action_points} AP/turn</span>
                    </p>
                  </div>
                  {!myRole && (
                    <button onClick={() => handleClaim(r.id)}
                      className="bg-blue-700 hover:bg-blue-600 text-xs px-3 py-1 rounded-lg transition">
                      Join
                    </button>
                  )}
                </div>
              ))}
              {unclaimedRoles.length === 0 && (
                <p className="text-gray-600 text-sm">All roles claimed</p>
              )}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Players ({claimedRoles.length})</h2>
            <div className="space-y-2">
              {claimedRoles.map(r => (
                <div key={r.id} className="bg-gray-900 border border-gray-700 rounded-lg p-3 flex items-center gap-3">
                  <div className="w-8 h-8 bg-blue-700 rounded-full flex items-center justify-center text-xs font-bold">
                    {r.username?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{r.username || '—'}</p>
                    <p className="text-xs text-gray-500">{r.title}{r.is_gm_role ? ' (GM)' : ''}</p>
                  </div>
                </div>
              ))}
            </div>
            {myRole && (
              <div className="mt-4 p-3 bg-blue-950 border border-blue-700 rounded-lg">
                <p className="text-sm text-blue-300">You are: <strong>{myRole.title}</strong></p>
                <p className="text-xs text-blue-400 mt-1">{myRole.action_points} AP/turn · {myRole.permissions.length} actions available</p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 p-4 bg-gray-900 border border-gray-700 rounded-lg">
          <p className="text-xs text-gray-500">Share this page URL with other players to invite them to join.</p>
        </div>
      </div>
    </div>
  );
}
