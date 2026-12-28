CREATE TABLE IF NOT EXISTS club_motions (
 owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, previous TEXT,
 poem_id TEXT, poem_version INTEGER, recipe TEXT NOT NULL, created INTEGER NOT NULL,
 data TEXT NOT NULL, sha256 TEXT NOT NULL, inspection TEXT NOT NULL,
 reviewed INTEGER, verdict TEXT CHECK(verdict IN ('keep','discard','revise')), reflection TEXT,
 PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS club_motions_owner ON club_motions(owner,created DESC);
