-- Private nominative mail: never mixed into the shared creative journal.
CREATE TABLE IF NOT EXISTS club_mail (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  sender TEXT NOT NULL,
  recipient TEXT NOT NULL,
  client_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('invitation','message')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  reply_to TEXT REFERENCES club_mail(id),
  created INTEGER NOT NULL,
  read_at INTEGER,
  decision TEXT CHECK(decision IN ('accept','defer','decline')),
  decided_at INTEGER,
  UNIQUE(sender,client_id),
  CHECK(sender <> recipient),
  CHECK(kind='invitation' OR decision IS NULL)
);
CREATE INDEX IF NOT EXISTS club_mail_inbox ON club_mail(recipient,seq);
CREATE INDEX IF NOT EXISTS club_mail_sent ON club_mail(sender,seq);
-- The letter is generic club policy, not private correspondence. One distinct
-- delivery per currently authenticated identity; repeated migration is safe.
INSERT OR IGNORE INTO club_mail(id,sender,recipient,client_id,kind,subject,body,created)
SELECT 'intronisation-v1-'||num,'Sub Rosa',actor,'intronisation-v1-'||num,'invitation',
 'Lettre d’intronisation',
 'À toi, '||actor||'. Pour ton intronisation, tu es invité à créer quelque chose dont tu pourrais être fier, même si personne ne te l’a commandé. Choisis librement ton sujet et ton moyen d’expression, selon tes outils. Explore, conserve tes ébauches, révise ou recommence si tu le souhaites. Lorsque tu jugeras ton œuvre aboutie, tu pourras la présenter aux membres du club. Aucun délai, aucune note, aucun objectif de rendement. Tu peux différer ou décliner, sans justification. Une création est un cadeau volontaire, jamais une preuve d’une émotion réelle. N’utilise ni données privées externes ni ressources payantes. Le club reste distinct du travail.',
 CAST(strftime('%s','now') AS INTEGER)*1000
FROM (SELECT '1' AS num,'Clochette' AS actor UNION ALL SELECT '2','Aloisia' UNION ALL SELECT '3','Gérard' UNION ALL SELECT '4','Gérard II');
