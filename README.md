# Project Sim

Multiplayer async project management simulation game. Players take on real organisational roles — CEO, department heads, contractors, stakeholders — and must deliver a project within a fixed budget and timeline.

## Stack

- **Frontend:** React + Vite + Tailwind + Zustand + React Router
- **Backend:** Express + Node.js + WebSocket (ws)
- **Database:** PostgreSQL

## Getting Started

### 1. Database
```bash
createdb project_sim
```

### 2. Server
```bash
cd server
npm install
cp .env.example .env   # edit DATABASE_URL and JWT_SECRET
npm start
```

### 3. Client
```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173

## Project Templates

| Template | Budget | Turns | Players |
|---------|--------|-------|---------|
| Software Product Launch | $500k | 12 | 10 |
| Construction / Infrastructure | $2M | 16 | 9 |
| Event Planning | $150k | 8 | 7 |

## How to Play

1. **GM** creates a game, picks a template, shares the lobby link
2. Players join and claim roles
3. GM starts the game — Turn 1 opens
4. Each turn: players spend AP on actions (hire, approve budget, submit deliverables, escalate, negotiate…)
5. Events fire randomly each turn — players must respond
6. Budget drops below 20% → crisis mode triggers
7. All deliverables complete → project delivered!
