import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { parse } from 'url';
import jwt from 'jsonwebtoken';
import { migrate } from './db/index.js';
import authRoutes from './routes/auth.js';
import gameRoutes from './routes/games.js';
import { joinRoom } from './ws/gameRoom.js';

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/games', gameRoutes);

app.get('/health', (_, res) => res.json({ ok: true }));

const server = createServer(app);
const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const { query } = parse(req.url, true);
  const { gameId, token } = query;
  if (!gameId || !token) { ws.close(); return; }
  try {
    jwt.verify(token, process.env.JWT_SECRET);
    joinRoom(gameId, ws);
    ws.send(JSON.stringify({ type: 'connected', gameId }));
  } catch {
    ws.close();
  }
});

const PORT = process.env.PORT || 3001;
migrate().then(() => {
  server.listen(PORT, () => console.log(`Server running on :${PORT}`));
}).catch(e => { console.error('Migration failed:', e); process.exit(1); });
