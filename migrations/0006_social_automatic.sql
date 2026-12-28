CREATE TABLE IF NOT EXISTS club_social_automatic (
 actor TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), updated INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS club_social_automatic_optout AFTER UPDATE OF enabled ON club_social_preferences
 WHEN NEW.enabled=0 BEGIN
 UPDATE club_social_automatic SET enabled=0,updated=NEW.updated WHERE actor=NEW.actor;
END;
