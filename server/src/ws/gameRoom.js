// WebSocket room manager — notify-only
const rooms = new Map(); // gameId -> Set<WebSocket>

export function joinRoom(gameId, ws) {
  if (!rooms.has(gameId)) rooms.set(gameId, new Set());
  rooms.get(gameId).add(ws);
  ws.on('close', () => rooms.get(gameId)?.delete(ws));
}

export function broadcast(gameId, payload) {
  const room = rooms.get(gameId);
  if (!room) return;
  const msg = JSON.stringify(payload);
  for (const client of room) {
    if (client.readyState === 1) client.send(msg);
  }
}
