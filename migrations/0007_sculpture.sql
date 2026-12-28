CREATE TABLE IF NOT EXISTS club_sculptures (
 owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, previous TEXT,
 recipe TEXT NOT NULL, created INTEGER NOT NULL,
 data TEXT, sha256 TEXT, inspection TEXT, reviewed INTEGER,
 verdict TEXT CHECK(verdict IN ('keep','discard','revise')), reflection TEXT,
 PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS club_sculptures_owner ON club_sculptures(owner,created DESC);
