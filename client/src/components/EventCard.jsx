import { useState } from 'react';

const SEVERITY_STYLE = {
  low: 'border-green-700 bg-green-950',
  medium: 'border-yellow-700 bg-yellow-950',
  high: 'border-orange-700 bg-orange-950',
  crisis: 'border-red-600 bg-red-950 animate-pulse',
};

const SEVERITY_BADGE = {
  low: 'bg-green-800 text-green-300',
  medium: 'bg-yellow-800 text-yellow-300',
  high: 'bg-orange-800 text-orange-300',
  crisis: 'bg-red-700 text-red-200',
};

export default function EventCard({ event, onRespond, myRole }) {
  const [chosen, setChosen] = useState(null);
  const [loading, setLoading] = useState(false);
  const isResolved = !!event.resolved_at;
  const canRespond = myRole && !isResolved;

  const handleRespond = async (idx) => {
    if (!canRespond) return;
    setLoading(true);
    try { await onRespond(event.id, idx); setChosen(idx); }
    catch (e) { alert(e.response?.data?.error || 'Failed'); }
    finally { setLoading(false); }
  };

  return (
    <div className={`border rounded-xl p-4 mb-3 ${SEVERITY_STYLE[event.severity]}`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <h3 className="font-semibold text-sm">{event.title}</h3>
        <span className={`text-xs px-2 py-0.5 rounded-full capitalize whitespace-nowrap ${SEVERITY_BADGE[event.severity]}`}>
          {event.severity}
        </span>
      </div>
      <p className="text-xs text-gray-300 mb-3">{event.description}</p>

      {isResolved ? (
        <p className="text-xs text-gray-500 italic">
          Resolved: {event.response_chosen?.label || 'Response recorded'}
        </p>
      ) : (
        <div className="space-y-2">
          {event.response_options.map((opt, i) => (
            <button key={i} onClick={() => handleRespond(i)} disabled={!canRespond || loading}
              className="w-full text-left text-xs bg-black/30 hover:bg-black/50 border border-white/10 rounded-lg px-3 py-2 transition disabled:opacity-50">
              <span className="font-medium">{opt.label}</span>
              <span className="text-gray-400 ml-2">
                ({opt.apCost} AP
                {opt.budgetImpact !== 0 && ` · ${opt.budgetImpact > 0 ? '+' : ''}$${(opt.budgetImpact/1000).toFixed(0)}k`}
                {opt.timelineImpact !== 0 && ` · ${opt.timelineImpact > 0 ? '+' : ''}${opt.timelineImpact} turns`}
                )
              </span>
            </button>
          ))}
          {!canRespond && <p className="text-xs text-gray-600">Waiting for assigned player to respond</p>}
        </div>
      )}
    </div>
  );
}
