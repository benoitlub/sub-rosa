CREATE TABLE IF NOT EXISTS owner_devices(
 digest TEXT PRIMARY KEY, policy TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS owner_devices_expiry ON owner_devices(expires);
