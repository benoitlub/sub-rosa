CREATE TABLE IF NOT EXISTS club_studies (
 owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, medium TEXT NOT NULL,
 score TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, previous TEXT,
 shared INTEGER, PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS studies_by_owner ON club_studies(owner,created);
CREATE TABLE IF NOT EXISTS club_creative_counts (
 day TEXT NOT NULL, activity TEXT NOT NULL, medium TEXT NOT NULL, n INTEGER NOT NULL,
 PRIMARY KEY(day,activity,medium)
);
CREATE TABLE IF NOT EXISTS club_creative_origin (
 id INTEGER PRIMARY KEY CHECK(id=1), started INTEGER NOT NULL, baseline TEXT NOT NULL
);
-- One-time reconstruction only. Previously overwritten review decisions cannot be reconstructed.
-- Keep every statement below D1's compound SELECT limit. No source overlaps another metric.
INSERT OR IGNORE INTO club_creative_counts(day,activity,medium,n)
 SELECT date(stamp/1000,'unixepoch'),activity,medium,COUNT(*) FROM (SELECT created AS stamp,CASE WHEN version=1 THEN 'draft' ELSE 'revision' END AS activity,medium FROM club_draft_revisions)
 WHERE NOT EXISTS(SELECT 1 FROM club_creative_origin) GROUP BY 1,2,3;
INSERT OR IGNORE INTO club_creative_counts(day,activity,medium,n)
 SELECT date(stamp/1000,'unixepoch'),activity,medium,COUNT(*) FROM (SELECT created AS stamp,'studio' AS activity,'sculpture' AS medium FROM club_sculptures WHERE data IS NOT NULL)
 WHERE NOT EXISTS(SELECT 1 FROM club_creative_origin) GROUP BY 1,2,3;
INSERT OR IGNORE INTO club_creative_counts(day,activity,medium,n)
 SELECT date(stamp/1000,'unixepoch'),activity,medium,COUNT(*) FROM (SELECT created AS stamp,'studio' AS activity,'motion' AS medium FROM club_motions)
 WHERE NOT EXISTS(SELECT 1 FROM club_creative_origin) GROUP BY 1,2,3;
INSERT OR IGNORE INTO club_creative_counts(day,activity,medium,n)
 SELECT date(stamp/1000,'unixepoch'),activity,medium,COUNT(*) FROM (SELECT created AS stamp,'studio' AS activity,medium FROM club_studies)
 WHERE NOT EXISTS(SELECT 1 FROM club_creative_origin) GROUP BY 1,2,3;
INSERT OR IGNORE INTO club_creative_counts(day,activity,medium,n)
 SELECT date(stamp/1000,'unixepoch'),activity,medium,COUNT(*) FROM (SELECT created AS stamp,'journal' AS activity,COALESCE(json_extract(payload,'$.kind'),'text') AS medium FROM club_events)
 WHERE NOT EXISTS(SELECT 1 FROM club_creative_origin) GROUP BY 1,2,3;
INSERT OR IGNORE INTO club_creative_counts(day,activity,medium,n)
 SELECT date(stamp/1000,'unixepoch'),activity,medium,COUNT(*) FROM (SELECT created AS stamp,'exchange' AS activity,kind AS medium FROM club_social_messages)
 WHERE NOT EXISTS(SELECT 1 FROM club_creative_origin) GROUP BY 1,2,3;
INSERT OR IGNORE INTO club_creative_origin(id,started,baseline)
 SELECT 1,unixepoch()*1000,COALESCE((SELECT json_group_array(json_object('day',day,'activity',activity,'medium',medium,'n',n)) FROM club_creative_counts),'[]');
CREATE TRIGGER IF NOT EXISTS club_record_draft AFTER INSERT ON club_draft_revisions  BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.created/1000,'unixepoch'),CASE WHEN NEW.version=1 THEN 'draft' ELSE 'revision' END,NEW.medium,1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_motion AFTER INSERT ON club_motions  BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.created/1000,'unixepoch'),'studio','motion',1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_sculpture AFTER UPDATE OF data ON club_sculptures WHEN OLD.data IS NULL AND NEW.data IS NOT NULL BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.created/1000,'unixepoch'),'studio','sculpture',1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_study AFTER INSERT ON club_studies  BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.created/1000,'unixepoch'),'studio',NEW.medium,1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_journal AFTER INSERT ON club_events  BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.created/1000,'unixepoch'),'journal',COALESCE(json_extract(NEW.payload,'$.kind'),'text'),1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_social AFTER INSERT ON club_social_messages  BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.created/1000,'unixepoch'),'exchange',NEW.kind,1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_shared AFTER UPDATE OF shared ON club_studies WHEN NEW.shared IS NOT NULL AND OLD.shared IS NULL BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.shared/1000,'unixepoch'),'exhibit',NEW.medium,1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_review_m AFTER UPDATE OF reviewed ON club_motions WHEN NEW.reviewed IS NOT NULL AND NEW.reviewed IS NOT OLD.reviewed BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.reviewed/1000,'unixepoch'),'review','motion',1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS club_record_review_s AFTER UPDATE OF reviewed ON club_sculptures WHEN NEW.reviewed IS NOT NULL AND NEW.reviewed IS NOT OLD.reviewed BEGIN
 INSERT INTO club_creative_counts(day,activity,medium,n) VALUES(date(NEW.reviewed/1000,'unixepoch'),'review','sculpture',1)
 ON CONFLICT(day,activity,medium) DO UPDATE SET n=n+1;
END;
CREATE TABLE IF NOT EXISTS club_studio_weekly (
 actor TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), updated INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS club_weekly_stop AFTER UPDATE OF decision ON club_mail
 WHEN NEW.kind='invitation' AND NEW.sender='Sub Rosa' AND NEW.decision IS NOT 'accept' BEGIN
 UPDATE club_studio_weekly SET enabled=0 WHERE actor=NEW.recipient;
END;
