//! Resume, history, per-series memory, playlists and session restore (SPEC §6, §16).
//! SQLite in WAL mode, versioned migrations, atomic writes.

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::path::Path;

const MIGRATIONS: &[&str] = &[
    // v1
    "CREATE TABLE files (
        id TEXT PRIMARY KEY,
        path TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        duration REAL NOT NULL DEFAULT 0,
        position REAL NOT NULL DEFAULT 0,
        watched INTEGER NOT NULL DEFAULT 0,
        play_count INTEGER NOT NULL DEFAULT 0,
        last_played INTEGER NOT NULL DEFAULT 0,
        series_key TEXT NOT NULL DEFAULT '',
        label TEXT NOT NULL DEFAULT '',
        is_stream INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX files_last ON files(last_played DESC);
    CREATE INDEX files_series ON files(series_key);
    CREATE TABLE series (key TEXT PRIMARY KEY, title TEXT NOT NULL, prefs TEXT NOT NULL DEFAULT '{}', order_override TEXT NOT NULL DEFAULT '');
    CREATE TABLE playlists (name TEXT PRIMARY KEY, items TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE sub_sync (file_id TEXT NOT NULL, sub_path TEXT NOT NULL, a REAL NOT NULL, b REAL NOT NULL, backup TEXT NOT NULL DEFAULT '', PRIMARY KEY(file_id, sub_path));
    CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    // v2: Xen chat history kept on the host
    "CREATE TABLE chat (party TEXT NOT NULL, ts INTEGER NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL);
     CREATE INDEX chat_party ON chat(party, ts);",
];

pub struct Db {
    conn: Connection,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HistoryEntry {
    pub id: String,
    pub path: String,
    pub title: String,
    pub duration: f64,
    pub position: f64,
    pub watched: bool,
    pub play_count: i64,
    pub last_played: i64,
    pub series_key: String,
    pub label: String,
    pub is_stream: bool,
}

impl HistoryEntry {
    pub fn progress(&self) -> f32 {
        if self.duration > 0.0 {
            (self.position / self.duration).clamp(0.0, 1.0) as f32
        } else {
            0.0
        }
    }
}

/// Per-series memory (SPEC §5).
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(default)]
pub struct SeriesPrefs {
    pub audio_lang: String,
    pub audio_title: String,
    pub sub_lang: String,
    pub sub_title: String,
    pub sub_visible: Option<bool>,
    pub sub_delay: f64,
    pub audio_delay: f64,
    pub upscale_preset: String,
    pub framegen: Option<bool>,
    pub auto_skip_intro: bool,
    pub aspect: String,
}

pub fn now() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

impl Db {
    pub fn open(path: &Path) -> Result<Db, String> {
        let conn = Connection::open(path).map_err(|e| format!("Can't open history database: {e}"))?;
        Self::init(conn)
    }

    pub fn memory() -> Db {
        Self::init(Connection::open_in_memory().unwrap()).unwrap()
    }

    fn init(conn: Connection) -> Result<Db, String> {
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;").map_err(|e| e.to_string())?;
        let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(|e| e.to_string())?;
        for (i, m) in MIGRATIONS.iter().enumerate().skip(version as usize) {
            conn.execute_batch(&format!("BEGIN; {m}; PRAGMA user_version = {}; COMMIT;", i + 1))
                .map_err(|e| format!("Database migration {} failed: {e}", i + 1))?;
        }
        Ok(Db { conn })
    }

    pub fn get(&self, id: &str) -> Option<HistoryEntry> {
        self.conn
            .query_row("SELECT id,path,title,duration,position,watched,play_count,last_played,series_key,label,is_stream FROM files WHERE id=?1", [id], row)
            .optional()
            .ok()
            .flatten()
    }

    pub fn touch(&self, e: &HistoryEntry) {
        let _ = self.conn.execute(
            "INSERT INTO files (id,path,title,duration,position,watched,play_count,last_played,series_key,label,is_stream)
             VALUES (?1,?2,?3,?4,?5,?6,1,?7,?8,?9,?10)
             ON CONFLICT(id) DO UPDATE SET path=?2, title=?3, duration=CASE WHEN ?4>0 THEN ?4 ELSE duration END,
               play_count=play_count+1, last_played=?7, series_key=?8, label=?9, is_stream=?10",
            params![e.id, e.path, e.title, e.duration, e.position, e.watched, now(), e.series_key, e.label, e.is_stream],
        );
    }

    pub fn save_position(&self, id: &str, position: f64, duration: f64, watched: bool) {
        let _ = self.conn.execute(
            "UPDATE files SET position=?2, duration=CASE WHEN ?3>0 THEN ?3 ELSE duration END, watched=MAX(watched, ?4), last_played=?5 WHERE id=?1",
            params![id, position, duration, watched, now()],
        );
    }

    pub fn set_watched(&self, id: &str, watched: bool) {
        let _ = self.conn.execute("UPDATE files SET watched=?2, position=CASE WHEN ?2 THEN 0 ELSE position END WHERE id=?1", params![id, watched]);
    }

    pub fn recent(&self, limit: usize, search: &str) -> Vec<HistoryEntry> {
        let mut st = match self.conn.prepare(
            "SELECT id,path,title,duration,position,watched,play_count,last_played,series_key,label,is_stream FROM files
             WHERE (?2 = '' OR title LIKE '%' || ?2 || '%' OR path LIKE '%' || ?2 || '%')
             ORDER BY last_played DESC LIMIT ?1",
        ) {
            Ok(s) => s,
            Err(_) => return vec![],
        };
        st.query_map(params![limit as i64, search], row).map(|r| r.flatten().collect()).unwrap_or_default()
    }

    /// Partially watched files, newest first, one per series.
    pub fn continue_watching(&self, limit: usize) -> Vec<HistoryEntry> {
        let mut seen = std::collections::HashSet::new();
        self.recent(200, "")
            .into_iter()
            .filter(|e| !e.watched && e.position > 10.0)
            .filter(|e| e.series_key.is_empty() || seen.insert(e.series_key.clone()))
            .take(limit)
            .collect()
    }

    pub fn delete(&self, id: &str) {
        let _ = self.conn.execute("DELETE FROM files WHERE id=?1", [id]);
    }

    pub fn clear_history(&self) {
        let _ = self.conn.execute("DELETE FROM files", []);
    }

    pub fn export_history(&self) -> String {
        serde_json::to_string_pretty(&self.recent(100_000, "")).unwrap_or_default()
    }

    pub fn import_history(&self, json: &str) -> Result<usize, String> {
        let v: Vec<HistoryEntry> = serde_json::from_str(json).map_err(|e| format!("Not a Xen history file: {e}"))?;
        for e in &v {
            self.touch(e);
            self.save_position(&e.id, e.position, e.duration, e.watched);
        }
        Ok(v.len())
    }

    /// The most recent unfinished episode of a series ("Continue S01E07?").
    pub fn series_resume(&self, key: &str) -> Option<HistoryEntry> {
        if key.is_empty() {
            return None;
        }
        self.conn
            .query_row(
                "SELECT id,path,title,duration,position,watched,play_count,last_played,series_key,label,is_stream FROM files
                 WHERE series_key=?1 ORDER BY last_played DESC LIMIT 1",
                [key],
                row,
            )
            .optional()
            .ok()
            .flatten()
    }

    pub fn series_prefs(&self, key: &str) -> SeriesPrefs {
        self.conn
            .query_row("SELECT prefs FROM series WHERE key=?1", [key], |r| r.get::<_, String>(0))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    }

    pub fn set_series_prefs(&self, key: &str, title: &str, p: &SeriesPrefs) {
        if key.is_empty() {
            return;
        }
        let _ = self.conn.execute(
            "INSERT INTO series (key,title,prefs) VALUES (?1,?2,?3) ON CONFLICT(key) DO UPDATE SET prefs=?3, title=?2",
            params![key, title, serde_json::to_string(p).unwrap_or_default()],
        );
    }

    /// User correction of series order for a folder (SPEC §5 "remembered for that folder").
    pub fn series_order(&self, key: &str) -> Option<Vec<String>> {
        self.conn
            .query_row("SELECT order_override FROM series WHERE key=?1", [key], |r| r.get::<_, String>(0))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
    }

    pub fn set_series_order(&self, key: &str, title: &str, order: &[String]) {
        let _ = self.conn.execute(
            "INSERT INTO series (key,title,order_override) VALUES (?1,?2,?3) ON CONFLICT(key) DO UPDATE SET order_override=?3",
            params![key, title, serde_json::to_string(order).unwrap_or_default()],
        );
    }

    pub fn save_playlist(&self, name: &str, items: &[String]) {
        let _ = self.conn.execute(
            "INSERT INTO playlists (name,items,updated) VALUES (?1,?2,?3) ON CONFLICT(name) DO UPDATE SET items=?2, updated=?3",
            params![name, serde_json::to_string(items).unwrap_or_default(), now()],
        );
    }

    pub fn load_playlist(&self, name: &str) -> Option<Vec<String>> {
        self.conn
            .query_row("SELECT items FROM playlists WHERE name=?1", [name], |r| r.get::<_, String>(0))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
    }

    pub fn playlists(&self) -> Vec<String> {
        let Ok(mut st) = self.conn.prepare("SELECT name FROM playlists WHERE name NOT LIKE '\\_%' ESCAPE '\\' ORDER BY updated DESC") else {
            return vec![];
        };
        st.query_map([], |r| r.get(0)).map(|r| r.flatten().collect()).unwrap_or_default()
    }

    pub fn kv_get(&self, key: &str) -> Option<String> {
        self.conn.query_row("SELECT value FROM kv WHERE key=?1", [key], |r| r.get(0)).ok()
    }

    pub fn kv_set(&self, key: &str, value: &str) {
        let _ = self.conn.execute("INSERT INTO kv (key,value) VALUES (?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2", params![key, value]);
    }

    pub fn save_sub_sync(&self, file_id: &str, sub: &str, a: f64, b: f64, backup: &str) {
        let _ = self.conn.execute(
            "INSERT INTO sub_sync (file_id,sub_path,a,b,backup) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(file_id,sub_path) DO UPDATE SET a=?3,b=?4,backup=?5",
            params![file_id, sub, a, b, backup],
        );
    }

    pub fn add_chat(&self, party: &str, who: &str, text: &str) {
        let _ = self.conn.execute("INSERT INTO chat (party,ts,who,text) VALUES (?1,?2,?3,?4)", params![party, now(), who, text]);
    }

    pub fn export_chat(&self, party: &str) -> String {
        let Ok(mut st) = self.conn.prepare("SELECT ts,who,text FROM chat WHERE party=?1 ORDER BY ts") else { return String::new() };
        st.query_map([party], |r| Ok(format!("[{}] {}: {}", r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))
            .map(|r| r.flatten().collect::<Vec<_>>().join("\n"))
            .unwrap_or_default()
    }
}

fn row(r: &rusqlite::Row) -> rusqlite::Result<HistoryEntry> {
    Ok(HistoryEntry {
        id: r.get(0)?,
        path: r.get(1)?,
        title: r.get(2)?,
        duration: r.get(3)?,
        position: r.get(4)?,
        watched: r.get(5)?,
        play_count: r.get(6)?,
        last_played: r.get(7)?,
        series_key: r.get(8)?,
        label: r.get(9)?,
        is_stream: r.get(10)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resume_roundtrip() {
        let db = Db::memory();
        let e = HistoryEntry { id: "h1".into(), path: "/a.mkv".into(), title: "A".into(), duration: 1200.0, series_key: "show".into(), ..Default::default() };
        db.touch(&e);
        db.save_position("h1", 345.5, 1200.0, false);
        let got = db.get("h1").unwrap();
        assert_eq!(got.position, 345.5);
        assert_eq!(db.continue_watching(5).len(), 1);
        // Moving the file keeps the same id: only the path updates.
        db.touch(&HistoryEntry { path: "/moved/a.mkv".into(), ..e.clone() });
        assert_eq!(db.get("h1").unwrap().path, "/moved/a.mkv");
        assert_eq!(db.get("h1").unwrap().position, 345.5);
        db.set_watched("h1", true);
        assert!(db.continue_watching(5).is_empty());
        let json = db.export_history();
        let db2 = Db::memory();
        assert_eq!(db2.import_history(&json).unwrap(), 1);
    }

    #[test]
    fn series_memory() {
        let db = Db::memory();
        let p = SeriesPrefs { audio_lang: "jpn".into(), sub_lang: "eng".into(), sub_delay: -0.2, ..Default::default() };
        db.set_series_prefs("tidewater", "Tidewater", &p);
        assert_eq!(db.series_prefs("tidewater"), p);
        db.save_playlist("Mine", &["a".into(), "b".into()]);
        assert_eq!(db.load_playlist("Mine").unwrap().len(), 2);
    }
}
