CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  template VARCHAR(20) NOT NULL CHECK (template IN ('software','construction','event')),
  status VARCHAR(20) NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','active','crisis','completed','failed')),
  gm_id UUID NOT NULL REFERENCES users(id),
  budget_total INT NOT NULL,
  budget_remaining INT NOT NULL,
  timeline_turns INT NOT NULL,
  current_turn INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  department VARCHAR(100),
  action_points INT NOT NULL DEFAULT 3,
  permissions JSONB NOT NULL DEFAULT '[]',
  player_id UUID REFERENCES users(id),
  is_gm_role BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  completed BOOLEAN DEFAULT FALSE,
  completed_by UUID REFERENCES users(id),
  completed_at TIMESTAMPTZ,
  turn_completed INT
);

CREATE TABLE IF NOT EXISTS turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  turn_number INT NOT NULL,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolving','closed'))
);

CREATE TABLE IF NOT EXISTS actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  turn_id UUID NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES users(id),
  role_id UUID NOT NULL REFERENCES roles(id),
  type VARCHAR(50) NOT NULL,
  payload JSONB DEFAULT '{}',
  ap_cost INT NOT NULL DEFAULT 1,
  budget_impact INT NOT NULL DEFAULT 0,
  timeline_impact INT NOT NULL DEFAULT 0,
  resolved_at TIMESTAMPTZ,
  outcome JSONB
);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  turn_number INT NOT NULL,
  type VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','crisis')),
  response_options JSONB NOT NULL DEFAULT '[]',
  resolved_by UUID REFERENCES users(id),
  response_chosen JSONB,
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS game_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  turn_number INT,
  actor_id UUID REFERENCES users(id),
  actor_role VARCHAR(100),
  message TEXT NOT NULL,
  ts TIMESTAMPTZ DEFAULT NOW()
);
