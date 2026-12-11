CREATE TABLE IF NOT EXISTS club_refuge_models (id TEXT PRIMARY KEY, refuge_id TEXT NOT NULL, owner TEXT NOT NULL, data TEXT, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS refuge_models_refuge ON club_refuge_models(refuge_id);
