import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../db/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadTemplate(templateId) {
  return JSON.parse(readFileSync(join(__dirname, `../data/templates/${templateId}.json`), 'utf8'));
}

export function getAllTemplates() {
  return ['software', 'construction', 'event'].map(loadTemplate);
}

export function getTemplate(templateId) {
  return loadTemplate(templateId);
}

export async function rollEvents(gameId, template, turnNumber) {
  // Roll 0-2 events from the pool randomly
  const pool_events = [...template.eventPool];
  const count = Math.floor(Math.random() * 3); // 0, 1, or 2
  if (count === 0) return [];

  const shuffled = pool_events.sort(() => 0.5 - Math.random());
  const selected = shuffled.slice(0, count);

  const inserted = [];
  for (const ev of selected) {
    const { rows } = await pool.query(
      `INSERT INTO events (game_id, turn_number, type, title, description, severity, response_options)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [gameId, turnNumber, ev.type, ev.title, ev.description, ev.severity, JSON.stringify(ev.responseOptions)]
    );
    inserted.push(rows[0]);
  }
  return inserted;
}

export async function checkCrisis(gameId) {
  const { rows } = await pool.query('SELECT * FROM games WHERE id = $1', [gameId]);
  const game = rows[0];
  if (!game || game.status !== 'active') return false;

  const budgetPct = game.budget_remaining / game.budget_total;
  const turnsLeft = game.timeline_turns - game.current_turn;
  const { rows: deliverables } = await pool.query(
    'SELECT * FROM deliverables WHERE game_id = $1 AND completed = FALSE', [gameId]
  );

  const crisisTrigger = budgetPct < 0.2 || (turnsLeft <= 2 && deliverables.length > 0);
  if (!crisisTrigger) return false;

  await pool.query(`UPDATE games SET status = 'crisis' WHERE id = $1`, [gameId]);

  // Inject a crisis event
  const reason = budgetPct < 0.2 ? 'budget' : 'timeline';
  const crisisEvent = {
    type: 'crisis_trigger',
    title: reason === 'budget' ? 'Budget Crisis' : 'Timeline Crisis',
    description: reason === 'budget'
      ? 'The project has burned through 80% of its budget. Emergency measures required immediately.'
      : 'The deadline is critically close with deliverables outstanding. Emergency escalation required.',
    severity: 'crisis',
    responseOptions: [
      { label: 'Emergency board meeting — request more funds', apCost: 3, budgetImpact: 100000, timelineImpact: 0 },
      { label: 'Cut non-critical scope immediately', apCost: 3, budgetImpact: 0, timelineImpact: 2 },
      { label: 'Accept failure and document lessons', apCost: 1, budgetImpact: 0, timelineImpact: 0 }
    ]
  };

  await pool.query(
    `INSERT INTO events (game_id, turn_number, type, title, description, severity, response_options)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [gameId, game.current_turn, crisisEvent.type, crisisEvent.title, crisisEvent.description,
     crisisEvent.severity, JSON.stringify(crisisEvent.responseOptions)]
  );

  return true;
}
