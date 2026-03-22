import { Router } from 'express';
import { pool } from '../db/index.js';
import { authMiddleware } from '../middleware/auth.js';
import { getTemplate, getAllTemplates } from '../engine/eventEngine.js';
import { resolveTurn } from '../engine/turnResolver.js';
import { broadcast } from '../ws/gameRoom.js';

const router = Router();
router.use(authMiddleware);

// --- Templates ---
router.get('/templates', (req, res) => {
  res.json(getAllTemplates().map(t => ({
    id: t.id, name: t.name, budget: t.budget,
    timelineTurns: t.timelineTurns, roles: t.roles, deliverables: t.deliverables
  })));
});

// --- Create game ---
router.post('/', async (req, res) => {
  const { name, template: templateId } = req.body;
  if (!name || !templateId) return res.status(400).json({ error: 'Missing fields' });
  const template = getTemplate(templateId);
  if (!template) return res.status(400).json({ error: 'Invalid template' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [game] } = await client.query(
      `INSERT INTO games (name, template, gm_id, budget_total, budget_remaining, timeline_turns)
       VALUES ($1, $2, $3, $4, $4, $5) RETURNING *`,
      [name, templateId, req.user.id, template.budget, template.timelineTurns]
    );
    // Create roles
    for (const role of template.roles) {
      await client.query(
        `INSERT INTO roles (game_id, title, department, action_points, permissions, is_gm_role)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [game.id, role.title, role.department, role.actionPoints,
         JSON.stringify(role.permissions), role.isGmRole || false]
      );
    }
    // Create deliverables
    for (const title of template.deliverables) {
      await client.query(
        `INSERT INTO deliverables (game_id, title) VALUES ($1, $2)`, [game.id, title]
      );
    }
    // GM auto-claims the GM role
    const { rows: [gmRole] } = await client.query(
      `UPDATE roles SET player_id = $1 WHERE game_id = $2 AND is_gm_role = TRUE RETURNING *`,
      [req.user.id, game.id]
    );
    await client.query('COMMIT');
    res.json({ game, gmRole });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

// --- List games (user's games) ---
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT g.*, u.username as gm_username FROM games g
     JOIN users u ON g.gm_id = u.id
     WHERE g.gm_id = $1 OR g.id IN (
       SELECT game_id FROM roles WHERE player_id = $1
     ) ORDER BY g.created_at DESC`,
    [req.user.id]
  );
  res.json(rows);
});

// --- Get single game ---
router.get('/:id', async (req, res) => {
  const { rows: [game] } = await pool.query(
    `SELECT g.*, u.username as gm_username FROM games g JOIN users u ON g.gm_id = u.id WHERE g.id = $1`,
    [req.params.id]
  );
  if (!game) return res.status(404).json({ error: 'Game not found' });
  const { rows: roles } = await pool.query(
    `SELECT r.*, u.username FROM roles r LEFT JOIN users u ON r.player_id = u.id WHERE r.game_id = $1`,
    [req.params.id]
  );
  const { rows: deliverables } = await pool.query(
    `SELECT * FROM deliverables WHERE game_id = $1 ORDER BY title`, [req.params.id]
  );
  const { rows: events } = await pool.query(
    `SELECT * FROM events WHERE game_id = $1 ORDER BY turn_number DESC, ts DESC LIMIT 10`,
    [req.params.id]
  );
  res.json({ game, roles, deliverables, events });
});

// --- Claim a role ---
router.post('/:id/roles/:roleId/claim', async (req, res) => {
  const { rows: [game] } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
  if (!game || game.status !== 'lobby') return res.status(400).json({ error: 'Game not in lobby' });
  const { rows: [role] } = await pool.query(
    'SELECT * FROM roles WHERE id = $1 AND game_id = $2', [req.params.roleId, req.params.id]
  );
  if (!role) return res.status(404).json({ error: 'Role not found' });
  if (role.player_id) return res.status(409).json({ error: 'Role already taken' });
  const { rows: [updated] } = await pool.query(
    'UPDATE roles SET player_id = $1 WHERE id = $2 RETURNING *',
    [req.user.id, req.params.roleId]
  );
  broadcast(req.params.id, { type: 'role_claimed', roleId: updated.id, username: req.user.username });
  res.json(updated);
});

// --- Start game ---
router.post('/:id/start', async (req, res) => {
  const { rows: [game] } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
  if (!game) return res.status(404).json({ error: 'Not found' });
  if (game.gm_id !== req.user.id) return res.status(403).json({ error: 'Only GM can start' });
  if (game.status !== 'lobby') return res.status(400).json({ error: 'Already started' });

  await pool.query(
    `UPDATE games SET status = 'active', started_at = NOW(), current_turn = 1 WHERE id = $1`,
    [req.params.id]
  );
  const { rows: [turn] } = await pool.query(
    `INSERT INTO turns (game_id, turn_number, ends_at) VALUES ($1, 1, NOW() + interval '48 hours') RETURNING *`,
    [req.params.id]
  );
  broadcast(req.params.id, { type: 'game_started', turnId: turn.id, turnNumber: 1 });
  res.json({ turn });
});

// --- Current turn ---
router.get('/:id/turns/current', async (req, res) => {
  const { rows: [turn] } = await pool.query(
    `SELECT * FROM turns WHERE game_id = $1 AND status = 'open' ORDER BY turn_number DESC LIMIT 1`,
    [req.params.id]
  );
  if (!turn) return res.status(404).json({ error: 'No open turn' });

  // Get player's spent AP this turn
  const { rows: myActions } = await pool.query(
    `SELECT SUM(ap_cost) as spent FROM actions WHERE turn_id = $1 AND player_id = $2`,
    [turn.id, req.user.id]
  );
  const { rows: [role] } = await pool.query(
    `SELECT * FROM roles WHERE game_id = $1 AND player_id = $2`, [req.params.id, req.user.id]
  );
  const spentAp = parseInt(myActions[0]?.spent || 0);
  const totalAp = role?.action_points || 0;

  res.json({ turn, spentAp, remainingAp: totalAp - spentAp, role });
});

// --- Submit action ---
router.post('/:id/actions', async (req, res) => {
  const { type, payload } = req.body;
  const { rows: [game] } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
  if (!game || !['active','crisis'].includes(game.status)) {
    return res.status(400).json({ error: 'Game not active' });
  }

  const { rows: [role] } = await pool.query(
    `SELECT * FROM roles WHERE game_id = $1 AND player_id = $2`, [req.params.id, req.user.id]
  );
  if (!role) return res.status(403).json({ error: 'You have no role in this game' });
  if (!role.permissions.includes(type)) return res.status(403).json({ error: `Your role cannot perform: ${type}` });

  const { rows: [turn] } = await pool.query(
    `SELECT * FROM turns WHERE game_id = $1 AND status = 'open' ORDER BY turn_number DESC LIMIT 1`,
    [req.params.id]
  );
  if (!turn) return res.status(400).json({ error: 'No open turn' });

  // AP check
  const { rows: spent } = await pool.query(
    `SELECT COALESCE(SUM(ap_cost), 0) as total FROM actions WHERE turn_id = $1 AND player_id = $2`,
    [turn.id, req.user.id]
  );
  const AP_COSTS = { hire: 2, approve_budget: 1, submit_deliverable: 1, escalate: 1,
                     negotiate: 2, request_update: 1, cut_scope: 3, emergency_fund: 0 };
  const cost = AP_COSTS[type] || 1;
  if (parseInt(spent[0].total) + cost > role.action_points) {
    return res.status(400).json({ error: 'Not enough action points' });
  }

  const { rows: [action] } = await pool.query(
    `INSERT INTO actions (turn_id, game_id, player_id, role_id, type, payload, ap_cost)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [turn.id, req.params.id, req.user.id, role.id, type, JSON.stringify(payload || {}), cost]
  );

  broadcast(req.params.id, { type: 'action_submitted', username: req.user.username, actionType: type });
  res.json(action);
});

// --- Advance turn (GM only) ---
router.post('/:id/turns/advance', async (req, res) => {
  const { rows: [game] } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
  if (!game) return res.status(404).json({ error: 'Not found' });
  if (game.gm_id !== req.user.id) return res.status(403).json({ error: 'Only GM can advance turns' });
  if (!['active','crisis'].includes(game.status)) {
    return res.status(400).json({ error: 'Game not active' });
  }

  const { rows: [turn] } = await pool.query(
    `SELECT * FROM turns WHERE game_id = $1 AND status = 'open' ORDER BY turn_number DESC LIMIT 1`,
    [req.params.id]
  );
  if (!turn) return res.status(400).json({ error: 'No open turn' });

  const result = await resolveTurn(req.params.id, turn.id);

  // Open next turn if still active
  let nextTurn = null;
  const { rows: [updatedGame] } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
  if (['active','crisis'].includes(updatedGame.status)) {
    const { rows: [nt] } = await pool.query(
      `INSERT INTO turns (game_id, turn_number, ends_at) VALUES ($1, $2, NOW() + interval '48 hours') RETURNING *`,
      [req.params.id, updatedGame.current_turn]
    );
    nextTurn = nt;
  }

  broadcast(req.params.id, { type: 'turn_resolved', result, nextTurn, gameStatus: result.status });
  res.json({ result, nextTurn });
});

// --- Respond to event ---
router.post('/:id/events/:eventId/respond', async (req, res) => {
  const { optionIndex } = req.body;
  const { rows: [event] } = await pool.query(
    `SELECT * FROM events WHERE id = $1 AND game_id = $2`, [req.params.eventId, req.params.id]
  );
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.resolved_at) return res.status(400).json({ error: 'Already resolved' });

  const options = event.response_options;
  const chosen = options[optionIndex];
  if (!chosen) return res.status(400).json({ error: 'Invalid option' });

  await pool.query(
    `UPDATE events SET resolved_by = $1, response_chosen = $2, resolved_at = NOW() WHERE id = $3`,
    [req.user.id, JSON.stringify(chosen), event.id]
  );
  // Apply budget/timeline impact
  const { rows: [game] } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
  const newBudget = Math.max(0, game.budget_remaining + (chosen.budgetImpact || 0));
  await pool.query(`UPDATE games SET budget_remaining = $1 WHERE id = $2`, [newBudget, req.params.id]);

  await pool.query(
    `INSERT INTO game_log (game_id, turn_number, actor_id, actor_role, message)
     VALUES ($1, $2, $3, $4, $5)`,
    [req.params.id, game.current_turn, req.user.id, 'Event Response',
     `Responded to "${event.title}": ${chosen.label}`]
  );

  broadcast(req.params.id, { type: 'event_resolved', eventId: event.id, response: chosen });
  res.json({ chosen, newBudget });
});

// --- Game log ---
router.get('/:id/log', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM game_log WHERE game_id = $1 ORDER BY ts DESC LIMIT 100`, [req.params.id]
  );
  res.json(rows);
});

// --- Events for a game ---
router.get('/:id/events', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM events WHERE game_id = $1 ORDER BY turn_number DESC`, [req.params.id]
  );
  res.json(rows);
});

export default router;
