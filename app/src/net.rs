//! Small HTTP helpers on top of ureq: JSON, resumable downloads with progress, SHA-256.
//! Proxies from HTTPS_PROXY / HTTP_PROXY / ALL_PROXY are honoured. Nothing identifying is sent:
//! the User-Agent is the generic product name and version.

use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

pub fn agent() -> ureq::Agent {
    let cfg = ureq::Agent::config_builder()
        .user_agent(format!("Xen/{}", env!("CARGO_PKG_VERSION")))
        .timeout_global(Some(Duration::from_secs(60 * 30)))
        .http_status_as_error(false)
        .proxy(ureq::Proxy::try_from_env())
        .build();
    ureq::Agent::new_with_config(cfg)
}

pub fn friendly(e: &ureq::Error) -> String {
    let s = e.to_string();
    if s.contains("dns") || s.contains("resolve") || s.contains("Connection") || s.contains("connect") {
        "You seem to be offline (couldn't reach the server).".into()
    } else if s.contains("timeout") || s.contains("Timeout") {
        "The server took too long to answer.".into()
    } else {
        s
    }
}

pub fn get_json<T: serde::de::DeserializeOwned>(url: &str) -> Result<T, String> {
    let mut res = agent()
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .call()
        .map_err(|e| friendly(&e))?;
    match res.status().as_u16() {
        200 => res.body_mut().with_config().limit(16 << 20).read_json::<T>().map_err(|e| e.to_string()),
        403 | 429 => Err("GitHub's rate limit was reached. Xen will try again later.".into()),
        404 => Err("Not found (no release published yet?).".into()),
        s => Err(format!("The server answered {s}.")),
    }
}

pub fn get_text(url: &str) -> Result<String, String> {
    let mut res = agent().get(url).call().map_err(|e| friendly(&e))?;
    if res.status().as_u16() != 200 {
        return Err(format!("The server answered {}.", res.status()));
    }
    res.body_mut().with_config().limit(32 << 20).read_to_string().map_err(|e| e.to_string())
}

#[derive(Default)]
pub struct Progress {
    pub done: AtomicU64,
    pub total: AtomicU64,
    pub cancel: AtomicBool,
}

impl Progress {
    pub fn fraction(&self) -> f32 {
        let t = self.total.load(Ordering::Relaxed);
        if t == 0 {
            0.0
        } else {
            (self.done.load(Ordering::Relaxed) as f64 / t as f64).min(1.0) as f32
        }
    }
}

/// Download to `dest`, resuming from `dest.part` when the server supports ranges.
/// Returns the SHA-256 of the complete file.
pub fn download(url: &str, dest: &Path, progress: &Arc<Progress>) -> Result<String, String> {
    let part = dest.with_extension(format!("{}part", dest.extension().map(|e| format!("{}.", e.to_string_lossy())).unwrap_or_default()));
    if let Some(dir) = dest.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let have = std::fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
    let mut req = agent().get(url);
    if have > 0 {
        req = req.header("Range", format!("bytes={have}-"));
    }
    let mut res = req.call().map_err(|e| friendly(&e))?;
    let status = res.status().as_u16();
    let (append, start) = match status {
        206 => (true, have),
        200 => (false, 0),
        416 if have > 0 => (true, have),
        s => return Err(format!("Download failed: the server answered {s}.")),
    };
    let len: u64 = res.headers().get("content-length").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok()).unwrap_or(0);
    progress.total.store(start + len, Ordering::Relaxed);
    progress.done.store(start, Ordering::Relaxed);
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(append)
        .write(true)
        .truncate(!append)
        .open(&part)
        .map_err(|e| format!("Can't write {}: {e}", part.display()))?;
    if status != 416 {
        let mut reader = res.body_mut().with_config().limit(u64::MAX).reader();
        let mut buf = vec![0u8; 256 * 1024];
        loop {
            if progress.cancel.load(Ordering::Relaxed) {
                return Err("Cancelled. The partial download is kept and will resume next time.".into());
            }
            let n = reader.read(&mut buf).map_err(|e| format!("Download interrupted: {e}. It will resume next time."))?;
            if n == 0 {
                break;
            }
            file.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            progress.done.fetch_add(n as u64, Ordering::Relaxed);
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);
    let sum = crate::hash::sha256_file(&part).map_err(|e| e.to_string())?;
    std::fs::rename(&part, dest).map_err(|e| format!("Can't finish download: {e}"))?;
    Ok(sum)
}

/// Find the checksum for `file_name` in a `SHA256SUMS`-style text (`<hex>  <name>` or `<hex> *<name>`).
pub fn checksum_for(sums: &str, file_name: &str) -> Option<String> {
    sums.lines().find_map(|l| {
        let mut it = l.split_whitespace();
        let h = it.next()?;
        let n = it.next()?.trim_start_matches('*');
        (n == file_name || n.ends_with(&format!("/{file_name}"))).then(|| h.to_lowercase())
    })
}

pub fn sha256_bytes(b: &[u8]) -> String {
    crate::hash::hex(&Sha256::digest(b))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checksums() {
        let s = "abc123  Xen-1.0.0-windows-x64-setup.exe\nDEF456 *xen_1.0.0_amd64.deb\n";
        assert_eq!(checksum_for(s, "Xen-1.0.0-windows-x64-setup.exe").as_deref(), Some("abc123"));
        assert_eq!(checksum_for(s, "xen_1.0.0_amd64.deb").as_deref(), Some("def456"));
        assert_eq!(checksum_for(s, "nope"), None);
    }
}
