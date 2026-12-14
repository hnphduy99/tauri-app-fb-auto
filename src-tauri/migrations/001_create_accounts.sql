CREATE TABLE accounts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT,
    fb_id      TEXT,
    contact    TEXT NOT NULL UNIQUE,
    password   TEXT NOT NULL,
    cookies    TEXT,
    status     TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_accounts_fb_id ON accounts (fb_id);
