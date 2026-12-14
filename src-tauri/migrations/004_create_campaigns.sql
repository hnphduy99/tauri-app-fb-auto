CREATE TABLE campaigns (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    account_id   INTEGER NOT NULL REFERENCES accounts (id),
    content_id   INTEGER NOT NULL REFERENCES contents (id),
    -- JSON array of group urls
    group_urls   TEXT NOT NULL,
    -- idle | running | paused | completed | stopped | failed
    status       TEXT NOT NULL DEFAULT 'idle',
    -- UTC "YYYY-MM-DD HH:MM:SS", NULL when not scheduled
    scheduled_at TEXT,
    total_runs   INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE campaign_results (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
    run_no      INTEGER NOT NULL,
    group_url   TEXT NOT NULL,
    success     INTEGER NOT NULL,
    post_url    TEXT,
    error       TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_campaign_results_campaign ON campaign_results (campaign_id);
CREATE INDEX idx_campaigns_schedule ON campaigns (scheduled_at);
