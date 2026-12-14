use std::{fs, path::Path, sync::Mutex};

use rusqlite::Connection;

use crate::error::AppResult;

/// Ordered, append-only list of migrations. Index + 1 == schema version
/// stored in `PRAGMA user_version`. Never edit an applied migration; add a new one.
const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/001_create_accounts.sql"),
    include_str!("../migrations/002_create_activity_logs.sql"),
    include_str!("../migrations/003_create_contents.sql"),
    include_str!("../migrations/004_create_campaigns.sql"),
    include_str!("../migrations/005_create_comment_campaigns.sql"),
    include_str!("../migrations/006_create_account_pages.sql"),
    include_str!("../migrations/007_add_page_id_to_comment_campaigns.sql"),
    include_str!("../migrations/008_create_account_groups.sql"),
    include_str!("../migrations/009_add_scheduled_at_to_comment_campaigns.sql"),
];

pub struct Db(pub Mutex<Connection>);

impl Db {
    pub fn open(app_data_dir: &Path) -> AppResult<Self> {
        fs::create_dir_all(app_data_dir)?;
        let mut conn = Connection::open(app_data_dir.join("app.db"))?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        migrate(&mut conn)?;
        // A crash mid-check would leave accounts stuck in "checking".
        conn.execute("UPDATE accounts SET status = 'pending' WHERE status = 'checking'", [])?;
        conn.execute("UPDATE campaigns SET status = 'idle' WHERE status IN ('running', 'paused')", [])?;
        conn.execute("UPDATE comment_campaigns SET status = 'idle' WHERE status IN ('running', 'paused')", [])?;
        Ok(Self(Mutex::new(conn)))
    }
}

fn migrate(conn: &mut Connection) -> AppResult<()> {
    let current: usize = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(current) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", i + 1)?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_apply_and_are_idempotent() {
        let mut conn = Connection::open_in_memory().unwrap();
        migrate(&mut conn).unwrap();
        migrate(&mut conn).unwrap();
        let v: usize = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(v, MIGRATIONS.len());
        conn.execute("INSERT INTO accounts (contact, password) VALUES ('a', 'b')", [])
            .unwrap();
    }
}
