import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';

const ICONS = { software: '💻', construction: '🏗️', event: '🎪' };

export default function CreateGame() {
  const { token } = useAuthStore();
  const { fetchTemplates, templates, createGame } = useGameStore();
  const [selected, setSelected] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const nav = useNavigate();

  useEffect(() => { fetchTemplates(token); }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (!selected) return setError('Select a project template');
    if (!name.trim()) return setError('Enter a project name');
    setError('');
    try {
      const { game } = await createGame(name, selected, token);
      nav(`/lobby/${game.id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create game');
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-2">New Game</h1>
        <p className="text-gray-400 text-sm mb-8">Choose a project type and name your game.</p>

        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {templates.map(t => (
            <button key={t.id} onClick={() => setSelected(t.id)}
              className={`p-4 rounded-xl border text-left transition ${
                selected === t.id
                  ? 'border-blue-500 bg-blue-950'
                  : 'border-gray-700 bg-gray-900 hover:border-gray-500'
              }`}>
              <div className="text-3xl mb-2">{ICONS[t.id]}</div>
              <p className="font-semibold text-sm">{t.name}</p>
              <p className="text-gray-400 text-xs mt-1">
                ${(t.budget / 1000).toFixed(0)}k · {t.timelineTurns} turns · {t.roles.length} roles
              </p>
              <ul className="mt-2 space-y-1">
                {t.deliverables.slice(0, 3).map(d => (
                  <li key={d} className="text-gray-500 text-xs">· {d}</li>
                ))}
                {t.deliverables.length > 3 && (
                  <li className="text-gray-600 text-xs">+ {t.deliverables.length - 3} more</li>
                )}
              </ul>
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="flex gap-3">
          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="Project name (e.g. Apex Platform v2)"
            className="flex-1 bg-gray-900 border border-gray-700 text-white rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500" />
          <button type="submit"
            className="bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded-lg text-sm font-medium transition">
            Create
          </button>
        </form>
      </div>
    </div>
  );
}
