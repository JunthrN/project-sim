import { useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';

export default function PostMortem() {
  const { id } = useParams();
  const { token } = useAuthStore();
  const { game, roles, deliverables, events, log, fetchGame, fetchLog } = useGameStore();

  useEffect(() => {
    fetchGame(id, token);
    fetchLog(id, token);
  }, [id, token]);

  if (!game) return <div className="min-h-screen bg-gray-950 flex items-center justify-center text-gray-400">Loading...</div>;

  const won = game.status === 'completed';
  const budgetSpent = game.budget_total - game.budget_remaining;
  const budgetPct = Math.round((budgetSpent / game.budget_total) * 100);
  const deliverablesDone = deliverables.filter(d => d.completed).length;
  const crisisEvents = events.filter(e => e.severity === 'crisis');

  // Actions by player
  const actionsByPlayer = log.reduce((acc, entry) => {
    const name = entry.actor_role || 'Unknown';
    acc[name] = (acc[name] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Link to={`/game/${id}`} className="text-gray-500 text-xs hover:text-gray-300">← Back to Board</Link>

        <div className={`mt-4 p-6 rounded-xl border text-center mb-8 ${won ? 'border-green-600 bg-green-950' : 'border-red-600 bg-red-950'}`}>
          <p className="text-4xl mb-2">{won ? '🏆' : '💥'}</p>
          <h1 className="text-2xl font-bold">{won ? 'Project Delivered Successfully' : 'Project Failed'}</h1>
          <p className="text-gray-400 mt-1">{game.name}</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Budget Used', value: `$${(budgetSpent / 1000).toFixed(0)}k`, sub: `${budgetPct}% of total` },
            { label: 'Budget Remaining', value: `$${(game.budget_remaining / 1000).toFixed(0)}k`, sub: `${100 - budgetPct}% saved` },
            { label: 'Deliverables', value: `${deliverablesDone}/${deliverables.length}`, sub: won ? 'All done' : 'Incomplete' },
            { label: 'Crisis Events', value: crisisEvents.length, sub: crisisEvents.length > 0 ? 'triggered' : 'none' },
          ].map(s => (
            <div key={s.label} className="bg-gray-900 border border-gray-700 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="text-xs text-gray-400 mt-1">{s.label}</p>
              <p className="text-xs text-gray-600">{s.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Deliverables</h2>
            <div className="space-y-2">
              {deliverables.map(d => (
                <div key={d.id} className={`flex items-center gap-3 p-3 rounded-lg border ${
                  d.completed ? 'border-green-800 bg-green-950/50' : 'border-red-800 bg-red-950/30'
                }`}>
                  <span>{d.completed ? '✅' : '❌'}</span>
                  <span className="text-sm">{d.title}</span>
                  {d.turn_completed && <span className="text-xs text-gray-500 ml-auto">Turn {d.turn_completed}</span>}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Player Contributions</h2>
            <div className="space-y-2">
              {Object.entries(actionsByPlayer).sort((a, b) => b[1] - a[1]).map(([role, count]) => (
                <div key={role} className="flex items-center gap-3 bg-gray-900 border border-gray-700 rounded-lg p-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium">{role}</p>
                    <div className="h-1.5 bg-gray-700 rounded-full mt-1 overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${Math.min(100, (count / Math.max(...Object.values(actionsByPlayer))) * 100)}%` }} />
                    </div>
                  </div>
                  <span className="text-sm text-gray-400">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Decision Log</h2>
          <div className="space-y-1 max-h-80 overflow-y-auto">
            {log.slice().reverse().map(entry => (
              <div key={entry.id} className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2 text-xs">
                <span className="text-gray-500">Turn {entry.turn_number} · {entry.actor_role}: </span>
                <span className="text-gray-300">{entry.message}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 text-center">
          <Link to="/" className="text-blue-400 hover:underline text-sm">← Back to Dashboard</Link>
        </div>
      </div>
    </div>
  );
}
