CREATE TABLE arena_pings (
  id TEXT PRIMARY KEY NOT NULL,
  room TEXT NOT NULL,
  round INTEGER NOT NULL,
  seat TEXT NOT NULL,
  team TEXT NOT NULL,
  kind TEXT NOT NULL,
  board TEXT NOT NULL,
  from_square TEXT,
  to_square TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX arena_pings_room ON arena_pings(room, round, team, created_at);
CREATE INDEX arena_pings_expiry ON arena_pings(expires_at);
