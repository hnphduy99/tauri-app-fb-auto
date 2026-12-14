ALTER TABLE comment_campaigns ADD COLUMN page_id INTEGER REFERENCES account_pages (id) ON DELETE SET NULL;
