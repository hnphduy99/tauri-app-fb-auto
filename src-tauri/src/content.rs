use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::{
    db::Db,
    error::{AppError, AppResult},
    logs,
};

const ALLOWED_EXT: &[&str] = &["png", "jpg", "jpeg", "webp", "gif"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Content {
    pub id: i64,
    pub title: String,
    pub body: String,
    pub image_paths: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentInput {
    pub title: String,
    pub body: String,
    pub image_paths: Vec<String>,
}

const COLUMNS: &str = "id, title, body, image_paths, created_at, updated_at";

fn from_row(r: &rusqlite::Row) -> rusqlite::Result<Content> {
    let raw: String = r.get(3)?;
    Ok(Content {
        id: r.get(0)?,
        title: r.get(1)?,
        body: r.get(2)?,
        image_paths: serde_json::from_str(&raw).unwrap_or_default(),
        created_at: r.get(4)?,
        updated_at: r.get(5)?,
    })
}

fn get(conn: &rusqlite::Connection, id: i64) -> AppResult<Content> {
    let sql = format!("SELECT {COLUMNS} FROM contents WHERE id = ?1");
    Ok(conn.query_row(&sql, [id], from_row)?)
}

pub fn media_dir(app: &AppHandle) -> AppResult<PathBuf> {
    let dir = app.path().app_data_dir()?.join("media");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn validate(input: &ContentInput) -> AppResult<()> {
    if input.title.trim().is_empty() || input.body.trim().is_empty() {
        return Err(AppError::msg("Tiêu đề và nội dung là bắt buộc"));
    }
    Ok(())
}

/// Copies picked images into the app's media dir (so they survive the source
/// being moved/deleted). Paths already inside the media dir are kept as is.
pub fn import_images(media: &Path, paths: &[String]) -> AppResult<Vec<String>> {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
    paths
        .iter()
        .enumerate()
        .map(|(i, p)| {
            let src = Path::new(p);
            if src.starts_with(media) {
                return Ok(p.clone());
            }
            let ext = src
                .extension()
                .and_then(|e| e.to_str())
                .map(str::to_lowercase)
                .filter(|e| ALLOWED_EXT.contains(&e.as_str()))
                .ok_or_else(|| AppError::msg(format!("Định dạng ảnh không hỗ trợ: {p}")))?;
            let dest = media.join(format!("{nanos}-{i}.{ext}"));
            fs::copy(src, &dest)
                .map_err(|e| AppError::msg(format!("Không thể sao chép ảnh {p}: {e}")))?;
            Ok(dest.to_string_lossy().into_owned())
        })
        .collect()
}

pub fn remove_files(media: &Path, paths: impl IntoIterator<Item = String>) {
    for p in paths {
        if Path::new(&p).starts_with(media) {
            let _ = fs::remove_file(p);
        }
    }
}

#[tauri::command]
pub fn list_contents(db: State<Db>) -> AppResult<Vec<Content>> {
    let conn = db.0.lock().unwrap();
    let sql = format!("SELECT {COLUMNS} FROM contents ORDER BY id ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn create_content(app: AppHandle, db: State<Db>, input: ContentInput) -> AppResult<Content> {
    validate(&input)?;
    let media = media_dir(&app)?;
    let images = import_images(&media, &input.image_paths)?;
    let json = serde_json::to_string(&images).unwrap();
    let content = {
        let conn = db.0.lock().unwrap();
        conn.execute(
            "INSERT INTO contents (title, body, image_paths) VALUES (?1, ?2, ?3)",
            (input.title.trim(), input.body.trim(), &json),
        )?;
        get(&conn, conn.last_insert_rowid())?
    };
    logs::add(&app, None, "info", "content", &format!("Đã tạo nội dung \"{}\"", content.title));
    Ok(content)
}

#[tauri::command]
pub fn update_content(
    app: AppHandle,
    db: State<Db>,
    id: i64,
    input: ContentInput,
) -> AppResult<Content> {
    validate(&input)?;
    let media = media_dir(&app)?;
    let old = get(&db.0.lock().unwrap(), id)?;
    let images = import_images(&media, &input.image_paths)?;
    let json = serde_json::to_string(&images).unwrap();
    let content = {
        let conn = db.0.lock().unwrap();
        conn.execute(
            "UPDATE contents SET title = ?1, body = ?2, image_paths = ?3, \
            updated_at = datetime('now') WHERE id = ?4",
            (input.title.trim(), input.body.trim(), &json, id),
        )?;
        get(&conn, id)?
    };
    remove_files(
        &media,
        old.image_paths.into_iter().filter(|p| !images.contains(p)),
    );
    logs::add(&app, None, "info", "content", &format!("Đã cập nhật nội dung \"{}\"", content.title));
    Ok(content)
}

#[tauri::command]
pub fn delete_content(app: AppHandle, db: State<Db>, id: i64) -> AppResult<()> {
    let media = media_dir(&app)?;
    let old = {
        let conn = db.0.lock().unwrap();
        let old = get(&conn, id)?;
        let used: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM campaigns WHERE content_id = ?1)",
            [id],
            |r| r.get(0),
        )?;
        if used {
            return Err(AppError::msg("Nội dung đang được dùng trong chiến dịch, hãy xoá chiến dịch trước"));
        }
        conn.execute("DELETE FROM contents WHERE id = ?1", [id])?;
        old
    };
    remove_files(&media, old.image_paths);
    logs::add(&app, None, "info", "content", &format!("Đã xoá nội dung \"{}\"", old.title));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn imports_copies_and_rejects_bad_extension() {
        let tmp = std::env::temp_dir().join(format!("fbauto-test-{}", std::process::id()));
        let media = tmp.join("media");
        fs::create_dir_all(&media).unwrap();
        let src = tmp.join("a.PNG");
        fs::write(&src, b"x").unwrap();
        let out = import_images(&media, &[src.to_string_lossy().into_owned()]).unwrap();
        assert!(Path::new(&out[0]).starts_with(&media) && Path::new(&out[0]).exists());
        // already-imported paths are kept
        assert_eq!(import_images(&media, &out).unwrap(), out);
        let bad = tmp.join("a.exe");
        fs::write(&bad, b"x").unwrap();
        assert!(import_images(&media, &[bad.to_string_lossy().into_owned()]).is_err());
        fs::remove_dir_all(tmp).unwrap();
    }
}
