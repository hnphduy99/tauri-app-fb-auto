use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: i64,
    pub name: Option<String>,
    pub fb_id: Option<String>,
    pub contact: String,
    pub password: String,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
    pub page_count: i64,
    pub group_count: i64,
}

impl Account {
    pub const COLUMNS: &'static str =
        "id, name, fb_id, contact, password, status, created_at, updated_at, (SELECT COUNT(*) FROM account_pages p WHERE p.account_id = accounts.id), (SELECT COUNT(*) FROM account_groups g WHERE g.account_id = accounts.id)";

    pub fn from_row(r: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(Self {
            id: r.get(0)?,
            name: r.get(1)?,
            fb_id: r.get(2)?,
            contact: r.get(3)?,
            password: r.get(4)?,
            status: r.get(5)?,
            created_at: r.get(6)?,
            updated_at: r.get(7)?,
            page_count: r.get(8)?,
            group_count: r.get(9)?,
        })
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountInput {
    pub contact: String,
    pub password: String,
}
