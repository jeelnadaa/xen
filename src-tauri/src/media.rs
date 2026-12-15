use super::*;
use axum::{
    body::Body,
    extract::{Path, State},
    http::{header, Request, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    io::{Read, Seek, SeekFrom},
    time::Duration,
};
use tauri_plugin_dialog::DialogExt;
use tower::ServiceExt;
use tower_http::{cors::CorsLayer, services::ServeFile};

const EXT: &[&str] = &[
    "mkv", "mp4", "m4v", "webm", "mov", "avi", "mpg", "mpeg", "mts", "m2ts", "ts", "ogv", "wmv",
    "flv", "flac", "opus", "mp3", "ogg", "m4a", "wav", "aac", "wma",
];
#[derive(Clone)]
pub enum Source {
    Local(PathBuf),
    Http(reqwest::Client, String),
}

pub fn router(c: Core) -> Router {
    let key = c.base.rsplit('/').next().unwrap();
    Router::new()
        .route(&format!("/{key}/{{id}}"), get(read_media))
        .with_state(c)
        .layer(CorsLayer::permissive())
}
async fn read_media(State(c): State<Core>, Path(id): Path<String>, req: Request<Body>) -> Response {
    let local = c.files.lock().unwrap().get(&id).cloned();
    let source = local.or_else(|| party::remote(&c, &id));
    match source {
        Some(Source::Local(path)) => serve(path, req).await,
        Some(Source::Http(client, url)) => proxy(client, url, req)
            .await
            .unwrap_or_else(|_| StatusCode::BAD_GATEWAY.into_response()),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
pub async fn serve(path: PathBuf, req: Request<Body>) -> Response {
    ServeFile::new(path)
        .oneshot(req)
        .await
        .unwrap()
        .into_response()
}
async fn proxy(client: reqwest::Client, url: String, req: Request<Body>) -> Result<Response> {
    let mut request = client.request(req.method().clone(), url);
    if let Some(range) = req.headers().get(header::RANGE) {
        request = request.header(header::RANGE, range)
    }
    let response = request.send().await.map_err(err)?;
    let mut res = Response::builder().status(response.status());
    for h in [
        header::CONTENT_LENGTH,
        header::CONTENT_TYPE,
        header::CONTENT_RANGE,
        header::ACCEPT_RANGES,
        header::LAST_MODIFIED,
    ] {
        if let Some(v) = response.headers().get(&h) {
            res = res.header(h, v);
        }
    }
    res.header(header::CACHE_CONTROL, "no-store")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .body(Body::from_stream(response.bytes_stream()))
        .map_err(err)
}
#[derive(Serialize)]
pub struct Item {
    id: String,
    file: String,
    path: PathBuf,
    src: String,
    size: u64,
    audio: bool,
    title: String,
    detail: String,
    pos: u32,
    duration: u32,
}
fn register(c: &Core, path: PathBuf) -> Option<Item> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    if !EXT.contains(&ext.as_str()) || !path.is_file() {
        return None;
    }
    let file = path.file_name()?.to_string_lossy().to_string();
    let mut f = std::fs::File::open(&path).ok()?;
    let size = f.metadata().ok()?.len();
    let mut hash = Sha256::new();
    hash.update(size.to_le_bytes());
    let mut buf = vec![0; size.min(65536) as usize];
    for offset in [0, size.saturating_sub(buf.len() as u64)] {
        f.seek(SeekFrom::Start(offset)).ok()?;
        f.read_exact(&mut buf).ok()?;
        hash.update(&buf);
    }
    let id = format!("{:x}", hash.finalize());
    let title = path.file_stem()?.to_string_lossy().to_string();
    c.files
        .lock()
        .unwrap()
        .insert(id.clone(), Source::Local(path.clone()));
    Some(Item {
        src: format!("{}/{id}", c.base),
        id,
        file,
        path,
        size,
        audio: EXT[14..].contains(&ext.as_str()),
        title,
        detail: ext.to_uppercase(),
        pos: 0,
        duration: 0,
    })
}
fn collect(c: &Core, paths: Vec<PathBuf>) -> Vec<Item> {
    paths
        .into_iter()
        .flat_map(|path| {
            walkdir::WalkDir::new(path)
                .max_depth(12)
                .into_iter()
                .flatten()
        })
        .filter(|e| e.file_type().is_file())
        .filter_map(|e| register(c, e.into_path()))
        .take(3000)
        .collect()
}
#[tauri::command]
pub async fn local(c: tauri::State<'_, Core>, paths: Vec<PathBuf>) -> Result<Vec<Item>> {
    let c = c.inner().clone();
    tokio::task::spawn_blocking(move || collect(&c, paths))
        .await
        .map_err(err)
}
// Only resolve entries already present in the selected file's directory.
// A neighbouring playlist cannot cause network requests or open arbitrary paths.
fn neighbours(path: &std::path::Path) -> Option<(Vec<PathBuf>, bool)> {
    let dir = path.parent()?;
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    let mut siblings = Vec::new();
    let mut playlists = Vec::new();
    for entry in std::fs::read_dir(dir).ok()?.flatten() {
        if !entry.file_type().is_ok_and(|kind| kind.is_file())
            || entry.file_name().to_string_lossy().starts_with('.')
        {
            continue;
        }
        let file = entry.path();
        let Some(extension) = file
            .extension()
            .and_then(|s| s.to_str())
            .map(str::to_ascii_lowercase)
        else {
            continue;
        };
        if matches!(extension.as_str(), "m3u" | "m3u8") {
            if playlists.len() < 32 {
                playlists.push(file)
            }
        } else if EXT.contains(&extension.as_str())
            && EXT[14..].contains(&extension.as_str()) == EXT[14..].contains(&ext.as_str())
        {
            siblings.push(file);
        }
    }
    siblings.sort();
    playlists.sort_by_key(|p| (p.file_stem() != path.file_stem(), p.clone()));
    let names: HashMap<_, _> = siblings
        .iter()
        .filter_map(|p| Some((p.file_name()?.to_str()?, p)))
        .collect();
    for playlist in playlists {
        let Ok(file) = std::fs::File::open(playlist) else {
            continue;
        };
        let mut text = String::new();
        if file.take(262145).read_to_string(&mut text).is_err()
            || text.len() > 262144
            || text.contains("#EXT-X-")
        {
            continue;
        }
        let entries: Vec<_> = text
            .trim_start_matches('\u{feff}')
            .lines()
            .map(|s| s.trim().trim_start_matches("./"))
            .filter(|s| !s.starts_with('#'))
            .filter_map(|s| names.get(s).map(|p| (*p).clone()))
            .collect();
        if entries.iter().any(|p| p == path) {
            return Some((entries, true));
        }
    }
    Some((siblings, false))
}

#[tauri::command]
pub async fn discover(c: tauri::State<'_, Core>, id: String) -> Result<(Vec<Item>, bool)> {
    let c = c.inner().clone();
    let Some(Source::Local(path)) = c.files.lock().unwrap().get(&id).cloned() else {
        return Err("Select a local media file first.".into());
    };
    tokio::task::spawn_blocking(move || {
        let (files, ordered) = neighbours(&path).unwrap_or_default();
        let from = files
            .iter()
            .position(|p| p == &path)
            .unwrap_or(0)
            .saturating_sub(250);
        let mut seen = std::collections::HashSet::new();
        (
            files
                .into_iter()
                .skip(from)
                .take(500)
                .filter(|p| seen.insert(p.clone()))
                .filter_map(|p| register(&c, p))
                .collect(),
            ordered,
        )
    })
    .await
    .map_err(err)
}
#[tauri::command]
pub async fn pick(
    app: tauri::AppHandle,
    c: tauri::State<'_, Core>,
    folder: bool,
) -> Result<Vec<Item>> {
    let paths = tokio::task::spawn_blocking(move || {
        let dlg = app.dialog().file();
        let files = if folder {
            dlg.blocking_pick_folder().map(|p| vec![p])
        } else {
            dlg.add_filter("Media", EXT).blocking_pick_files()
        };
        files
            .unwrap_or_default()
            .into_iter()
            .filter_map(|f| f.into_path().ok())
            .collect()
    })
    .await
    .map_err(err)?;
    local(c, paths).await
}
#[tauri::command]
pub fn launch_files() -> Vec<PathBuf> {
    std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .filter(|p| p.is_file())
        .collect()
}

fn tool(c: &Core, name: &str) -> tokio::process::Command {
    let path = c
        .tools
        .join(format!("{name}{}", std::env::consts::EXE_SUFFIX));
    let mut cmd = tokio::process::Command::new(if path.is_file() {
        path
    } else {
        PathBuf::from(name)
    });
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    cmd.kill_on_drop(true);
    cmd
}
fn web_url(s: &str) -> Result<reqwest::Url> {
    reqwest::Url::parse(s)
        .ok()
        .filter(|u| {
            matches!(u.scheme(), "http" | "https")
                && u.host().is_some()
                && u.username().is_empty()
                && u.password().is_none()
        })
        .ok_or("Enter an HTTP or HTTPS URL without credentials.".into())
}
#[tauri::command]
pub async fn resolve(
    c: tauri::State<'_, Core>,
    url: String,
    extract: bool,
) -> Result<serde_json::Value> {
    let mut link = web_url(&url)?;
    let mut title = None;
    let mut headers = reqwest::header::HeaderMap::new();
    let mut hls = link.path().to_ascii_lowercase().ends_with(".m3u8");
    if extract {
        let mut cmd = tool(&c, "yt-dlp");
        cmd.args([
            "--ignore-config",
            "--no-playlist",
            "--no-cache-dir",
            "--socket-timeout",
            "10",
            "--retries",
            "1",
            "--no-warnings",
            "--dump-json",
            "-f",
            "b[ext=mp4][protocol=https]/b[ext=mp4]/b",
            "--",
            &url,
        ]);
        let out = tokio::time::timeout(Duration::from_secs(45), cmd.output())
            .await
            .map_err(|_| "Link resolver timed out.")?
            .map_err(|_| "yt-dlp is unavailable.")?;
        let data: serde_json::Value = serde_json::from_slice(&out.stdout)
            .map_err(|_| "The site did not provide a playable public stream.")?;
        link = web_url(data["url"].as_str().ok_or("No media URL found.")?)?;
        title = data["title"].as_str().map(String::from);
        hls = data["protocol"]
            .as_str()
            .is_some_and(|p| p.contains("m3u8"));
        for (name, key) in [
            ("User-Agent", header::USER_AGENT),
            ("Referer", header::REFERER),
            ("Origin", header::ORIGIN),
        ] {
            if let Some(v) = data["http_headers"][name]
                .as_str()
                .and_then(|s| s.parse().ok())
            {
                headers.insert(key, v);
            }
        }
    }
    if hls {
        return Ok(serde_json::json!({"src":link.as_str(),"title":title,"hls":true}));
    }
    let client = reqwest::Client::builder()
        .default_headers(headers)
        .connect_timeout(Duration::from_secs(12))
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(err)?;
    let id = token();
    c.files
        .lock()
        .unwrap()
        .insert(id.clone(), Source::Http(client, link.to_string()));
    Ok(serde_json::json!({"src":format!("{}/{id}",c.base),"title":title,"hls":false}))
}

fn local_path(c: &Core, id: &str) -> Result<PathBuf> {
    match c.files.lock().unwrap().get(id) {
        Some(Source::Local(path)) => Ok(path.clone()),
        _ => Err("Open a local video first.".into()),
    }
}

#[tauri::command]
pub async fn subtitles(
    c: tauri::State<'_, Core>,
    id: String,
    index: Option<u16>,
) -> Result<String> {
    let path = local_path(&c, &id)?;
    if let Some(i) = index {
        let mut cmd = tool(&c, "ffmpeg");
        cmd.args([
            "-nostdin",
            "-v",
            "error",
            "-protocol_whitelist",
            "file,pipe",
            "-i",
        ])
        .arg(path)
        .args([
            "-map",
            &format!("0:s:{i}"),
            "-c:s",
            "srt",
            "-f",
            "srt",
            "-fs",
            "8388608",
            "pipe:1",
        ]);
        let result = tokio::time::timeout(Duration::from_secs(60), cmd.output())
            .await
            .map_err(|_| "Subtitle extraction timed out.")?
            .map_err(err)?;
        if !result.status.success() {
            return Err("No readable text track at this number.".into());
        }
        return Ok(String::from_utf8_lossy(&result.stdout).into_owned());
    }
    for ext in ["srt", "vtt"] {
        let file = path.with_extension(ext);
        if tokio::fs::symlink_metadata(&file)
            .await
            .is_ok_and(|m| m.is_file() && m.len() <= 8 * 1024 * 1024)
        {
            return tokio::fs::read_to_string(file).await.map_err(err);
        }
    }
    Ok(String::new())
}

#[tauri::command]
pub async fn export_media(
    app: tauri::AppHandle,
    c: tauri::State<'_, Core>,
    id: String,
    mode: String,
) -> Result<String> {
    let path = local_path(&c, &id)?;
    let (ext, options): (&str, &[&str]) = match mode.as_str() {
        "MP4 · H.264 + AAC" => ("mp4", &[]),
        "MKV · Copy tracks" => (
            "mkv",
            &["-map", "0:v?", "-map", "0:a?", "-map", "0:s?", "-c", "copy"],
        ),
        "Audio · MP3" => ("mp3", &["-vn", "-sn", "-c:a", "libmp3lame", "-q:a", "2"]),
        "Audio · FLAC" => ("flac", &["-vn", "-sn", "-c:a", "flac"]),
        "Audio · WAV" => ("wav", &["-vn", "-sn", "-c:a", "pcm_s16le"]),
        _ => return Err("Unknown format.".into()),
    };
    let file_name = format!(
        "{}-export.{ext}",
        path.file_stem().unwrap_or_default().to_string_lossy()
    );
    let output = tokio::task::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Output", &[ext])
            .set_file_name(file_name)
            .blocking_save_file()
    })
    .await
    .map_err(err)?;
    let Some(file) = output else {
        return Ok("Export cancelled.".into());
    };
    let dest = file.into_path().map_err(err)?;
    if dest.extension().and_then(|s| s.to_str()) != Some(ext) || dest.exists() {
        return Err(format!(
            "Choose a new .{ext} filename. Existing files are never overwritten."
        ));
    }
    let tmp = c.cache.join(format!("{}.{ext}", token()));
    if options.is_empty() {
        encode(&c, &path, &tmp).await?
    } else {
        let result = tool(&c, "ffmpeg")
            .args([
                "-nostdin",
                "-v",
                "error",
                "-protocol_whitelist",
                "file,pipe",
                "-i",
            ])
            .arg(path)
            .args(options)
            .arg(&tmp)
            .status()
            .await
            .map_err(err)?;
        if !result.success() {
            return Err("Export failed. Check the format and source tracks.".into());
        }
    }
    let mut input = tokio::fs::File::open(&tmp).await.map_err(err)?;
    let mut output = tokio::fs::File::create_new(dest).await.map_err(err)?;
    tokio::io::copy(&mut input, &mut output)
        .await
        .map_err(err)?;
    output.sync_all().await.map_err(err)?;
    drop(input);
    let _ = tokio::fs::remove_file(tmp).await;
    Ok("Export saved.".into())
}

#[tauri::command]
pub async fn convert(c: tauri::State<'_, Core>, id: String) -> Result<String> {
    let path = local_path(&c, &id)?;
    let target = c.cache.join(format!("{}.mp4", token()));
    encode(&c, &path, &target).await?;
    let key = token();
    c.files
        .lock()
        .unwrap()
        .insert(key.clone(), Source::Local(target));
    Ok(format!("{}/{key}", c.base))
}

async fn encode(c: &Core, path: &std::path::Path, target: &std::path::Path) -> Result<()> {
    let encoders: &[&str] = if cfg!(target_os = "macos") {
        &["h264_videotoolbox", "libx264"]
    } else {
        &["h264_nvenc", "h264_qsv", "h264_amf", "libx264"]
    };
    for &encoder in encoders {
        let hw = encoder != "libx264";
        let mut cmd = tool(c, "ffmpeg");
        cmd.args([
            "-nostdin",
            "-v",
            "error",
            "-y",
            "-protocol_whitelist",
            "file,pipe",
        ]);
        if hw {
            cmd.args(["-hwaccel", "auto"]);
        }
        cmd.arg("-i").arg(path).args([
            "-map",
            "0:v:0?",
            "-map",
            "0:a:0?",
            "-sn",
            "-c:v",
            encoder,
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
        ]);
        {
            cmd.args([
                "-pix_fmt",
                "yuv420p",
                "-vf",
                "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            ]);
            if !hw {
                cmd.args(["-preset", "veryfast", "-crf", "21"]);
            }
        }
        let status = cmd
            .arg(target)
            .status()
            .await
            .map_err(|_| "FFmpeg is unavailable.")?;
        if status.success() {
            return Ok(());
        }
    }
    Err("Could not convert this media with FFmpeg.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn playlist_discovery() {
        let dir = std::env::temp_dir().join(token());
        std::fs::create_dir(&dir).unwrap();
        for name in [
            "a.mp4",
            "b.MKV",
            "c.webm",
            "music.mp3",
            ".hidden.mov",
            "subs.srt",
        ] {
            std::fs::write(dir.join(name), name).unwrap();
        }
        let a = dir.join("a.mp4");
        let (siblings, ordered) = neighbours(&a).unwrap();
        assert_eq!(siblings.len(), 3);
        assert!(!ordered);
        std::fs::write(
            dir.join("list.m3u8"),
            "#EXTM3U\nb.MKV\n../other.mp4\nhttps://example.com\n./a.mp4",
        )
        .unwrap();
        assert_eq!(neighbours(&a).unwrap(), (vec![dir.join("b.MKV"), a], true));
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[tokio::test]
    async fn local_ranges() {
        let c = Core::init(Default::default(), std::env::temp_dir())
            .await
            .unwrap();
        let p = c.cache.join(format!("{}.mp4", token()));
        std::fs::write(&p, b"0123456789").unwrap();
        let item = register(&c, p.clone()).unwrap();
        let res = reqwest::Client::new()
            .get(&item.src)
            .header("range", "bytes=3-5")
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), 206);
        assert_eq!(res.bytes().await.unwrap().as_ref(), b"345");
        assert_eq!(
            reqwest::get(format!("{}/missing", c.base))
                .await
                .unwrap()
                .status(),
            404
        );
        std::fs::remove_file(p).unwrap();
    }
}
