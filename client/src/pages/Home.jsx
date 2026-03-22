import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';

export default function Home() {
  const { token, user, logout } = useAuthStore();
  const { listGames } = useGameStore();
  const [games, setGames] = useState([]);
  const nav = useNavigate();

  useEffect(() => {
    listGames(token).then(setGames).catch(() => {});
  }, [token]);

  const STATUS_COLOR = {
    lobby: 'text-yellow-400', active: 'text-green-400',
    crisis: 'text-red-400', completed: 'text-blue-400', failed: 'text-gray-400'
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">Project Sim</h1>
            <p className="text-gray-400 text-sm mt-1">Welcome, {user?.username}</p>
          </div>
          <div className="flex gap-3">
            <Link to="/games/new"
              className="bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded-lg text-sm font-medium transition">
              + New Game
            </Link>
            <button onClick={() => { logout(); nav('/login'); }}
              className="text-gray-400 hover:text-white text-sm px-3 py-2 rounded-lg transition">
              Sign out
            </button>
          </div>
        </div>

        <h2 className="text-lg font-semibold mb-4">Your Games</h2>
        {games.length === 0 ? (
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-8 text-center text-gray-500">
            <p>No games yet.</p>
            <Link to="/games/new" className="text-blue-400 hover:underline text-sm mt-2 block">
              Create your first game
            </Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {games.map(g => (
              <Link key={g.id} to={`/game/${g.id}`}
                className="bg-gray-900 border border-gray-700 hover:border-gray-500 rounded-xl p-4 flex items-center justify-between transition">
                <div>
                  <p className="font-semibold">{g.name}</p>
                  <p className="text-gray-500 text-xs mt-1">{g.template} · GM: {g.gm_username}</p>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-medium capitalize ${STATUS_COLOR[g.status]}`}>{g.status}</p>
                  <p className="text-gray-500 text-xs">Turn {g.current_turn} / {g.timeline_turns}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
