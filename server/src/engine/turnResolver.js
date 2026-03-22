import { pool } from '../db/index.js';
import { rollEvents, checkCrisis, getTemplate } from './eventEngine.js';

const ACTION_DEFS = {
  hire:              { apCost: 2, budgetImpact: -20000 },
  approve_budget:    { apCost: 1, budgetImpact: 0 },
  submit_deliverable:{ apCost: 1, budgetImpact: 0 },
  escalate:          { apCost: 1, budgetImpact: 0 },
  negotiate:         { apCost: 2, budgetImpact: 5000 },
  request_update:    { apCost: 1, budgetImpact: 0 },
  cut_scope:         { apCost: 3, budgetImpact: 30000 },
  emergency_fund:    { apCost: 0, budgetImpact: 100000 },
};

export async function resolveTurn(gameId, turnId) {
  const { rows: [game] } = await pool.query('SELECT * FROM games WHERE id = $1', [gameId]);
  const { rows: actions } = await pool.query(
    'SELECT a.*, r.title as role_title, u.username FROM actions a JOIN roles r ON a.role_id = r.id JOIN users u ON a.player_id = u.id WHERE a.turn_id = $1',
    [turnId]
  );

  let budgetDelta = 0;
  let timelineDelta = 0;

  for (const action of actions) {
    const def = ACTION_DEFS[action.type] || { budgetImpact: 0 };
    let impact = def.budgetImpact;

    // Special: submit_deliverable advances a deliverable
    if (action.type === 'submit_deliverable' && action.payload?.deliverable_id) {
      await pool.query(
        `UPDATE deliverables SET completed = TRUE, completed_by = $1, completed_at = NOW(), turn_completed = $2
         WHERE id = $3 AND game_id = $4 AND completed = FALSE`,
        [action.player_id, game.current_turn, action.payload.deliverable_id, gameId]
      );
    }

    budgetDelta += impact;
    await pool.query(
      `UPDATE actions SET budget_impact = $1, timeline_impact = $2, resolved_at = NOW(),
       outcome = $3 WHERE id = $4`,
      [impact, 0, JSON.stringify({ message: outcomeMessage(action.type, action.payload) }), action.id]
    );

    await pool.query(
      `INSERT INTO game_log (game_id, turn_number, actor_id, actor_role, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [gameId, game.current_turn, action.player_id, action.role_title,
       `${action.username} (${action.role_title}): ${outcomeMessage(action.type, action.payload)}`]
    );
  }

  // Apply budget change
  const newBudget = Math.max(0, game.budget_remaining + budgetDelta);
  await pool.query(
    `UPDATE games SET budget_remaining = $1, current_turn = current_turn + 1 WHERE id = $2`,
    [newBudget, gameId]
  );

  // Close this turn
  await pool.query(`UPDATE turns SET status = 'closed' WHERE id = $1`, [turnId]);

  // Check if all deliverables done → game complete
  const { rows: pending } = await pool.query(
    'SELECT * FROM deliverables WHERE game_id = $1 AND completed = FALSE', [gameId]
  );
  if (pending.length === 0) {
    await pool.query(`UPDATE games SET status = 'completed', ended_at = NOW() WHERE id = $1`, [gameId]);
    return { status: 'completed', events: [] };
  }

  // Check if out of turns → failed
  const { rows: [updated] } = await pool.query('SELECT * FROM games WHERE id = $1', [gameId]);
  if (updated.current_turn > updated.timeline_turns) {
    await pool.query(`UPDATE games SET status = 'failed', ended_at = NOW() WHERE id = $1`, [gameId]);
    return { status: 'failed', events: [] };
  }

  // Crisis check
  await checkCrisis(gameId);

  // Roll new events
  const template = getTemplate(game.template);
  const newEvents = await rollEvents(gameId, template, updated.current_turn);

  return { status: updated.status, events: newEvents };
}

function outcomeMessage(type, payload) {
  const msgs = {
    hire: `Hired a new resource (cost: $20,000)`,
    approve_budget: `Approved budget request`,
    submit_deliverable: `Submitted deliverable`,
    escalate: payload?.message ? `Escalated: ${payload.message}` : `Escalated an issue`,
    negotiate: payload?.message ? `Negotiated: ${payload.message}` : `Conducted negotiation`,
    request_update: `Requested a status update`,
    cut_scope: `Cut project scope (saved $30,000)`,
    emergency_fund: `Injected emergency funds (+$100,000)`,
  };
  return msgs[type] || `Performed action: ${type}`;
}
