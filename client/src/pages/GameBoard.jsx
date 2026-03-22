import { useEffect, useCallback, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { useGameSocket } from '../hooks/useGameSocket';
import EventCard from '../components/EventCard';

const ACTION_LIST = [
  { type: 'hire', label: 'Hire Resource', ap: 2, desc: 'Bring in a new contractor or staff member' },
  { type: 'approve_budget', label: 'Approve Budget', ap: 1, desc: 'Approve a pending budget request' },
  { type: 'submit_deliverable', label: 'Submit Deliverable', ap: 1, desc: 'Mark a project deliverable as complete' },
  { type: 'escalate', label: 'Escalate Issue', ap: 1, desc: 'Flag an issue to senior leadership' },
  { type: 'negotiate', label: 'Negotiate', ap: 2, desc: 'Negotiate terms with a stakeholder or vendor' },
  { type: 'request_update', label: 'Request Update', ap: 1, desc: 'Request a status update from the team' },
  { type: 'cut_scope', label: 'Cut Scope', ap: 3, desc: 'Remove a deliverable to save budget/time' },
  { type: 'emergency_fund', label: 'Emergency Fund', ap: 0, desc: 'Inject emergency funding (+$100k)' },
];

export default function GameBoard() {
  const { id } = useParams();
  const { token, user } = useAuthStore();
  const { game, roles, deliverables, events, currentTurn, remainingAp, myRole,
          fetchGame, fetchCurrentTurn, fetchLog, log, submitAction, respondToEvent,
          advanceTurn, applyWsUpdate } = useGameStore();

  const [activeTab, setActiveTab] = useState('board');
  const [actionForm, setActionForm] = useState(null);
  const [actionMsg, setActionMsg] = useState('');
  const [selectedDeliverable, setSelectedDeliverable] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    await fetchGame(id, token);
    await fetchCurrentTurn(id, token);
  }, [id, token]);

  const refreshLog = useCallback(() => fetchLog(id, token), [id, token]);

  useEffect(() => { refresh(); refreshLog(); }, [id, token]);

  const onWs = useCallback((msg) => {
    applyWsUpdate(msg);
    if (['turn_resolved','action_submitted','event_resolved','game_started'].includes(msg.type)) {
      refresh(); refreshLog();
    }
  }, [refresh, refreshLog]);

  useGameSocket(id, token, onWs);

  const handleAction = async (e) => {
    e.preventDefault();
    if (!actionForm) return;
    setSubmitting(true);
    try {
      const payload = {};
      if (actionMsg) payload.message = actionMsg;
      if (actionForm === 'submit_deliverable' && selectedDeliverable) {
        payload.deliverable_id = selectedDeliverable;
      }
      await submitAction(id, actionForm, payload, token);
      setActionForm(null); setActionMsg(''); setSelectedDeliverable('');
      await refresh();
    } catch (e) {
      alert(e.response?.data?.error || 'Action failed');
    } finally { setSubmitting(false); }
  };

  const handleAdvance = async () => {
    if (!confirm('Advance to next turn? All unspent AP will be lost.')) return;
    try { await advanceTurn(id, token); await refresh(); refreshLog(); }
    catch (e) { alert(e.response?.data?.error || 'Failed'); }
  };

  if (!game) return <div className="min-h-screen bg-gray-950 flex items-center justify-center text-gray-400">Loading...</div>;

  const isGm = game.gm_id === user?.id;
  const budgetPct = game.budget_remaining / game.budget_total;
  const turnPct = game.current_turn / game.timeline_turns;
  const unresolved = events.filter(e => !e.resolved_at);
  const isCrisis = game.status === 'crisis';
  const pendingDeliverables = deliverables.filter(d => !d.completed);
  const myPermissions = myRole?.permissions || [];

  const budgetColor = budgetPct > 0.5 ? 'bg-green-500' : budgetPct > 0.2 ? 'bg-yellow-500' : 'bg-red-500';

  return (
    <div className={`min-h-screen text-white ${isCrisis ? 'bg-red-950' : 'bg-gray-950'}`}>
      {isCrisis && (
        <div className="bg-red-700 text-white text-center py-2 text-sm font-bold tracking-wide animate-pulse">
          ⚠ CRISIS MODE — Immediate action required
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <Link to="/" className="text-gray-500 text-xs hover:text-gray-300">← Dashboard</Link>
            <h1 className="text-xl font-bold mt-1">{game.name}</h1>
            <p className="text-gray-400 text-xs capitalize">{game.template} · {game.status} · Turn {game.current_turn}/{game.timeline_turns}</p>
          </div>
          {isGm && currentTurn && ['active','crisis'].includes(game.status) && (
            <button onClick={handleAdvance}
              className="bg-gray-700 hover:bg-gray-600 px-4 py-2 text-sm rounded-lg transition">
              Advance Turn →
            </button>
          )}
        </div>

        {/* Budget & Timeline Gauges */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
            <div className="flex justify-between text-xs text-gray-400 mb-2">
              <span>Budget</span>
              <span>${(game.budget_remaining / 1000).toFixed(0)}k / ${(game.budget_total / 1000).toFixed(0)}k</span>
            </div>
            <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${budgetColor}`}
                style={{ width: `${Math.max(0, budgetPct * 100)}%` }} />
            </div>
          </div>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
            <div className="flex justify-between text-xs text-gray-400 mb-2">
              <span>Timeline</span>
              <span>Turn {game.current_turn} / {game.timeline_turns}</span>
            </div>
            <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, turnPct * 100)}%` }} />
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-gray-900 p-1 rounded-lg w-fit">
          {['board','actions','log'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-md text-sm capitalize transition ${
                activeTab === tab ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'
              }`}>
              {tab}
              {tab === 'board' && unresolved.length > 0 && (
                <span className="ml-1 bg-red-600 text-white text-xs px-1.5 rounded-full">{unresolved.length}</span>
              )}
            </button>
          ))}
        </div>

        {/* Board Tab */}
        {activeTab === 'board' && (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Deliverables */}
            <div>
              <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Deliverables</h2>
              <div className="space-y-2">
                {deliverables.map(d => (
                  <div key={d.id} className={`flex items-center gap-3 p-3 rounded-lg border ${
                    d.completed ? 'border-green-800 bg-green-950/50' : 'border-gray-700 bg-gray-900'
                  }`}>
                    <span className={`text-lg ${d.completed ? '✅' : '⬜'}`}>
                      {d.completed ? '✅' : '⬜'}
                    </span>
                    <span className={`text-sm ${d.completed ? 'line-through text-gray-500' : ''}`}>{d.title}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Events */}
            <div>
              <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Active Events {unresolved.length > 0 && <span className="text-red-400">({unresolved.length})</span>}
              </h2>
              {events.length === 0 ? (
                <p className="text-gray-600 text-sm">No events yet</p>
              ) : (
                events.map(ev => (
                  <EventCard key={ev.id} event={ev} myRole={myRole}
                    onRespond={(evId, idx) => respondToEvent(id, evId, idx, token).then(refresh)} />
                ))
              )}
            </div>
          </div>
        )}

        {/* Actions Tab */}
        {activeTab === 'actions' && (
          <div>
            {currentTurn ? (
              <div>
                <div className="flex items-center gap-4 mb-4">
                  <div className="bg-blue-900 border border-blue-700 rounded-lg px-4 py-2">
                    <p className="text-xs text-blue-400">Action Points Remaining</p>
                    <p className="text-2xl font-bold text-blue-200">{remainingAp}</p>
                  </div>
                  {myRole && <p className="text-sm text-gray-400">Role: <strong>{myRole.title}</strong></p>}
                </div>

                <div className="grid sm:grid-cols-2 gap-3 mb-6">
                  {ACTION_LIST.filter(a => myPermissions.includes(a.type)).map(a => (
                    <button key={a.type} onClick={() => setActionForm(a.type === actionForm ? null : a.type)}
                      disabled={remainingAp < a.ap}
                      className={`p-3 rounded-xl border text-left transition ${
                        actionForm === a.type
                          ? 'border-blue-500 bg-blue-950'
                          : remainingAp < a.ap
                          ? 'border-gray-800 bg-gray-900/50 opacity-40 cursor-not-allowed'
                          : 'border-gray-700 bg-gray-900 hover:border-gray-500'
                      }`}>
                      <div className="flex justify-between items-start">
                        <p className="font-medium text-sm">{a.label}</p>
                        <span className="text-xs text-gray-400">{a.ap} AP</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{a.desc}</p>
                    </button>
                  ))}
                </div>

                {actionForm && (
                  <form onSubmit={handleAction} className="bg-gray-900 border border-gray-700 rounded-xl p-4">
                    <h3 className="font-semibold text-sm mb-3">{ACTION_LIST.find(a => a.type === actionForm)?.label}</h3>
                    {actionForm === 'submit_deliverable' && (
                      <select value={selectedDeliverable} onChange={e => setSelectedDeliverable(e.target.value)}
                        className="w-full bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none">
                        <option value="">Select deliverable...</option>
                        {pendingDeliverables.map(d => (
                          <option key={d.id} value={d.id}>{d.title}</option>
                        ))}
                      </select>
                    )}
                    {['escalate','negotiate'].includes(actionForm) && (
                      <textarea value={actionMsg} onChange={e => setActionMsg(e.target.value)}
                        placeholder="Describe your action..."
                        className="w-full bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm mb-3 h-20 focus:outline-none resize-none" />
                    )}
                    <button type="submit" disabled={submitting}
                      className="bg-blue-600 hover:bg-blue-500 px-5 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50">
                      {submitting ? 'Submitting...' : 'Submit Action'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="text-center py-12 text-gray-500">
                <p>No open turn. {isGm ? 'Advance the turn to open the next one.' : 'Waiting for GM to open next turn.'}</p>
              </div>
            )}
          </div>
        )}

        {/* Log Tab */}
        {activeTab === 'log' && (
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {log.length === 0 ? (
              <p className="text-gray-600 text-sm">No log entries yet</p>
            ) : (
              log.map(entry => (
                <div key={entry.id} className="bg-gray-900 border border-gray-800 rounded-lg px-3 py-2">
                  <div className="flex justify-between text-xs text-gray-500 mb-0.5">
                    <span>{entry.actor_role}</span>
                    <span>Turn {entry.turn_number} · {new Date(entry.ts).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-sm text-gray-200">{entry.message}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* Completed / Failed */}
        {['completed','failed'].includes(game.status) && (
          <div className={`mt-8 p-6 rounded-xl border text-center ${
            game.status === 'completed' ? 'border-green-600 bg-green-950' : 'border-red-600 bg-red-950'
          }`}>
            <p className="text-2xl mb-2">{game.status === 'completed' ? '🎉' : '💥'}</p>
            <p className="font-bold text-lg">{game.status === 'completed' ? 'Project Delivered!' : 'Project Failed'}</p>
            <p className="text-sm text-gray-400 mt-1">
              Final budget: ${(game.budget_remaining / 1000).toFixed(0)}k remaining of ${(game.budget_total / 1000).toFixed(0)}k
            </p>
            <Link to={`/game/${id}/postmortem`}
              className="inline-block mt-4 bg-white/10 hover:bg-white/20 px-5 py-2 rounded-lg text-sm transition">
              View Post-Mortem →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
