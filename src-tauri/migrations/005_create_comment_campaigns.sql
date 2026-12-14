CREATE TABLE comment_campaigns (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    name              TEXT NOT NULL,
    account_id        INTEGER NOT NULL REFERENCES accounts (id),
    -- JSON array of { text: string, imagePath: string | null }
    comments_json     TEXT NOT NULL,
    -- JSON array of Facebook post URLs
    post_urls         TEXT NOT NULL,
    delay_comment_sec INTEGER NOT NULL DEFAULT 1,
    delay_post_sec    INTEGER NOT NULL DEFAULT 2,
    -- idle | running | paused | completed | stopped | failed
    status            TEXT NOT NULL DEFAULT 'idle',
    total_runs        INTEGER NOT NULL DEFAULT 0,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE comment_results (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id  INTEGER NOT NULL REFERENCES comment_campaigns (id) ON DELETE CASCADE,
    run_no       INTEGER NOT NULL,
    post_url     TEXT NOT NULL,
    comment_text TEXT NOT NULL,
    success      INTEGER NOT NULL,
    comment_url  TEXT,
    error        TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_comment_results_campaign ON comment_results (campaign_id);
