CREATE TABLE account_pages (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id       INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    page_id          TEXT NOT NULL,
    delegate_page_id TEXT,
    name             TEXT NOT NULL,
    avatar_url       TEXT,
    page_url         TEXT,
    cookies          TEXT,
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (account_id, page_id)
);

CREATE INDEX idx_account_pages_account ON account_pages (account_id);

ALTER TABLE campaigns ADD COLUMN page_id INTEGER REFERENCES account_pages (id) ON DELETE SET NULL;
