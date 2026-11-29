//! Fast partial file identity (SPEC §6): size + SHA-256 of the first, middle and last 64 KiB.
//! Survives renames, moves and drive-letter changes; costs three small reads.
//! Also provides the OpenSubtitles movie hash used for hash-based subtitle search.

use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

const CHUNK: u64 = 64 * 1024;

pub fn partial_hash(path: &Path) -> std::io::Result<String> {
    let mut f = File::open(path)?;
    let size = f.metadata()?.len();
    let mut h = Sha256::new();
    h.update(size.to_le_bytes());
    let mut buf = vec![0u8; CHUNK as usize];
    for off in [0, size / 2, size.saturating_sub(CHUNK)] {
        f.seek(SeekFrom::Start(off))?;
        let n = read_up_to(&mut f, &mut buf)?;
        h.update(&buf[..n]);
    }
    Ok(hex(&h.finalize()[..16]))
}

fn read_up_to(f: &mut File, buf: &mut [u8]) -> std::io::Result<usize> {
    let mut total = 0;
    while total < buf.len() {
        let n = f.read(&mut buf[total..])?;
        if n == 0 {
            break;
        }
        total += n;
    }
    Ok(total)
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn sha256_file(path: &Path) -> std::io::Result<String> {
    let mut f = File::open(path)?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
    }
    Ok(hex(&h.finalize()))
}

/// OpenSubtitles hash: file size + 64-bit sums of the first and last 64 KiB.
pub fn opensubtitles_hash(path: &Path) -> std::io::Result<String> {
    let mut f = File::open(path)?;
    let size = f.metadata()?.len();
    if size < CHUNK {
        return Err(std::io::Error::other("file too small for a subtitle hash"));
    }
    let mut hash = size;
    let mut buf = vec![0u8; CHUNK as usize];
    for off in [0, size - CHUNK] {
        f.seek(SeekFrom::Start(off))?;
        f.read_exact(&mut buf)?;
        for c in buf.chunks_exact(8) {
            hash = hash.wrapping_add(u64::from_le_bytes(c.try_into().unwrap()));
        }
    }
    Ok(format!("{hash:016x}"))
}

/// Streams are identified by a normalized URL (scheme/host lowercased, tracking params dropped).
pub fn url_identity(url: &str) -> String {
    let u = url.trim();
    let (base, query) = u.split_once('?').unwrap_or((u, ""));
    let base = match base.split_once("://") {
        Some((scheme, rest)) => {
            let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
            format!("{}://{}/{}", scheme.to_lowercase(), host.to_lowercase().trim_start_matches("www."), path.trim_end_matches('/'))
        }
        None => base.to_string(),
    };
    let mut params: Vec<&str> = query
        .split('&')
        .filter(|p| !p.is_empty() && !p.starts_with("utm_") && !p.starts_with("si=") && !p.starts_with("feature="))
        .collect();
    params.sort();
    let mut h = Sha256::new();
    h.update(base.as_bytes());
    h.update(params.join("&").as_bytes());
    format!("url-{}", hex(&h.finalize()[..16]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stable_across_rename() {
        let dir = std::env::temp_dir();
        let a = dir.join(format!("xen-hash-a-{}", std::process::id()));
        let b = dir.join(format!("xen-hash-b-{}", std::process::id()));
        let data: Vec<u8> = (0..300_000u32).map(|i| (i % 251) as u8).collect();
        std::fs::write(&a, &data).unwrap();
        let h1 = partial_hash(&a).unwrap();
        std::fs::rename(&a, &b).unwrap();
        assert_eq!(h1, partial_hash(&b).unwrap());
        let mut changed = data.clone();
        changed[150_000] ^= 1;
        std::fs::write(&b, &changed).unwrap();
        assert_ne!(h1, partial_hash(&b).unwrap());
        assert_eq!(opensubtitles_hash(&b).unwrap().len(), 16);
        std::fs::remove_file(&b).ok();
    }

    #[test]
    fn tiny_and_empty_files() {
        let p = std::env::temp_dir().join(format!("xen-hash-empty-{}", std::process::id()));
        std::fs::write(&p, b"").unwrap();
        assert!(partial_hash(&p).is_ok());
        std::fs::remove_file(&p).ok();
    }

    #[test]
    fn url_normalization() {
        assert_eq!(
            url_identity("HTTPS://www.Example.com/watch/?b=2&a=1&utm_source=x"),
            url_identity("https://example.com/watch?a=1&b=2")
        );
    }
}
