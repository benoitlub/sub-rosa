-- Private append-only creative revisions, separate from journal and mailbox.
CREATE TABLE IF NOT EXISTS club_draft_revisions (
  owner TEXT NOT NULL,
  draft_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 40),
  client_id TEXT NOT NULL,
  title TEXT NOT NULL,
  medium TEXT NOT NULL CHECK(medium IN ('poem','fiction','essay','visual-concept','sound-concept','other')),
  intention TEXT NOT NULL,
  content TEXT NOT NULL,
  reflection TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('working','ready','abandoned')),
  created INTEGER NOT NULL,
  PRIMARY KEY(owner,draft_id,version),
  UNIQUE(owner,client_id)
);
CREATE INDEX IF NOT EXISTS club_draft_owner ON club_draft_revisions(owner,draft_id,version DESC);
