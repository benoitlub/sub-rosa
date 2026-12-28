CREATE TABLE IF NOT EXISTS club_social_preferences (
 actor TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS club_social_rooms (
 id TEXT PRIMARY KEY, host TEXT NOT NULL, peer1 TEXT NOT NULL, peer2 TEXT,
 topic TEXT NOT NULL, intent TEXT NOT NULL, created INTEGER NOT NULL,
 decision1 TEXT NOT NULL DEFAULT 'pending' CHECK(decision1 IN ('pending','accept','defer','decline')),
 decision2 TEXT NOT NULL DEFAULT 'pending' CHECK(decision2 IN ('pending','accept','defer','decline')),
 closed INTEGER, CHECK(host<>peer1 AND (peer2 IS NULL OR (peer2<>host AND peer2<>peer1)))
);
CREATE TABLE IF NOT EXISTS club_social_messages (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL REFERENCES club_social_rooms(id),
 actor TEXT NOT NULL, client_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('conversation','feedback','collaboration','work')),
 body TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(room,actor,client_id)
);
CREATE INDEX IF NOT EXISTS club_social_messages_room ON club_social_messages(room,seq);
-- Leaving social mode permanently ends all pending and active encounters.
CREATE TRIGGER IF NOT EXISTS club_social_optout AFTER UPDATE OF enabled ON club_social_preferences
 WHEN NEW.enabled=0 BEGIN
 UPDATE club_social_rooms SET closed=NEW.updated WHERE closed IS NULL AND (host=NEW.actor OR peer1=NEW.actor OR peer2=NEW.actor);
END;
