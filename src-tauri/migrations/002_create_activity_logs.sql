CREATE TABLE activity_logs (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id      INTEGER,
    account_contact TEXT,
    level           TEXT NOT NULL DEFAULT 'info',
    action          TEXT NOT NULL,
    message         TEXT NOT NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_activity_logs_account ON activity_logs (account_id);
CREATE INDEX idx_activity_logs_created ON activity_logs (created_at DESC);
