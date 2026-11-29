//! Filename parsing, natural sort and series detection (SPEC §5).

use regex::Regex;
use std::cmp::Ordering;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

pub const VIDEO_EXTS: &[&str] = &[
    "mkv", "mp4", "m4v", "avi", "webm", "ts", "m2ts", "mov", "ogm", "ogv", "wmv", "flv", "mpg", "mpeg", "vob", "3gp",
    "rmvb", "divx", "f4v", "mts", "y4m",
];
pub const AUDIO_EXTS: &[&str] = &["mp3", "flac", "opus", "ogg", "m4a", "aac", "wav", "wv", "ape", "alac", "mka"];
pub const SUB_EXTS: &[&str] = &["srt", "ass", "ssa", "vtt", "sub", "idx", "sup", "smi", "ttml", "lrc"];

pub fn has_ext(p: &Path, exts: &[&str]) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .map(|e| exts.iter().any(|x| x.eq_ignore_ascii_case(e)))
        .unwrap_or(false)
}

pub fn is_media(p: &Path) -> bool {
    has_ext(p, VIDEO_EXTS) || has_ext(p, AUDIO_EXTS)
}

/// Natural ("human") order: `Ep 2` < `Ep 10`, case-insensitive, digit runs compared by value.
pub fn natural_cmp(a: &str, b: &str) -> Ordering {
    let (mut ai, mut bi) = (a.chars().peekable(), b.chars().peekable());
    loop {
        match (ai.peek().copied(), bi.peek().copied()) {
            (None, None) => return a.cmp(b),
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let mut na = String::new();
                while let Some(c) = ai.peek().copied().filter(|c| c.is_ascii_digit()) {
                    na.push(c);
                    ai.next();
                }
                let mut nb = String::new();
                while let Some(c) = bi.peek().copied().filter(|c| c.is_ascii_digit()) {
                    nb.push(c);
                    bi.next();
                }
                let ta = na.trim_start_matches('0');
                let tb = nb.trim_start_matches('0');
                let o = ta.len().cmp(&tb.len()).then_with(|| ta.cmp(tb)).then_with(|| na.len().cmp(&nb.len()));
                if o != Ordering::Equal {
                    return o;
                }
            }
            (Some(x), Some(y)) => {
                let o = x.to_lowercase().cmp(y.to_lowercase());
                if o != Ordering::Equal {
                    return o;
                }
                ai.next();
                bi.next();
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct ParsedName {
    pub title: String,
    pub season: Option<u32>,
    pub episode: Option<f32>,
    /// Second episode for multi-episode files (`S01E05-E06`).
    pub episode_end: Option<f32>,
    pub special: bool,
    pub group: Option<String>,
    pub version: Option<u32>,
}

impl ParsedName {
    /// "S01E05", "E05", "SP2" or empty.
    pub fn label(&self) -> String {
        match (self.season, self.episode) {
            (_, None) => String::new(),
            (Some(s), Some(e)) => format!("S{:02}E{}", s, fmt_ep(e)),
            (None, Some(e)) if self.special => format!("SP{}", fmt_ep(e)),
            (None, Some(e)) => format!("E{}", fmt_ep(e)),
        }
    }
    pub fn key(&self) -> String {
        normalize_title(&self.title)
    }
}

fn fmt_ep(e: f32) -> String {
    if e.fract() == 0.0 {
        format!("{:02}", e as u32)
    } else {
        format!("{e}")
    }
}

pub fn normalize_title(t: &str) -> String {
    t.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect()
}

struct Patterns {
    group: Regex,
    brackets: Regex,
    noise: Regex,
    sxe: Regex,
    nxn: Regex,
    ep_word: Regex,
    special: Regex,
    dash_num: Regex,
    trailing_num: Regex,
    version: Regex,
    year: Regex,
    season_word: Regex,
}

fn patterns() -> &'static Patterns {
    static P: OnceLock<Patterns> = OnceLock::new();
    P.get_or_init(|| Patterns {
        group: Regex::new(r"^\s*\[([^\]]+)\]").unwrap(),
        brackets: Regex::new(r"\[[^\]]*\]|\{[^}]*\}|\((?:[^)]*?(?:\d{3,4}p|x26[45]|hevc|avc|bd|web|aac|flac|10.?bit|dual|multi)[^)]*)\)").unwrap(),
        noise: Regex::new(r"(?i)\b(2160p|1080p|720p|576p|480p|4k|uhd|x26[45]|h\.?26[45]|hevc|avc|av1|vp9|10.?bit|8.?bit|hdr(?:10)?\+?|dv|dovi|web-?dl|web-?rip|webrip|bluray|blu-ray|bdrip|bd|remux|dvdrip|hdtv|aac(?:2\.0)?|ac3|eac3|dts(?:-hd)?|truehd|atmos|flac|opus|dual[ ._-]?audio|multi[ ._-]?subs?|proper|repack|amzn|nf|dsnp|hmax|cr)\b").unwrap(),
        sxe: Regex::new(r"(?i)\bs(\d{1,2})[ ._-]?e(\d{1,4}(?:\.\d)?)(?:[ ._-]?(?:-|e)[ ._-]?e?(\d{1,4}))?").unwrap(),
        nxn: Regex::new(r"(?i)\b(\d{1,2})x(\d{2,3})\b").unwrap(),
        ep_word: Regex::new(r"(?i)\b(?:ep(?:isode)?|第)[ ._-]?(\d{1,4}(?:\.\d)?)").unwrap(),
        special: Regex::new(r"(?i)\b(ova|oad|sp|special|specials|s00)[ ._-]?(\d{1,3})?\b").unwrap(),
        dash_num: Regex::new(r"\s-\s(\d{1,4}(?:\.\d)?)(?:v(\d))?(?:\s|$)").unwrap(),
        trailing_num: Regex::new(r"(?:^|[ ._])(\d{1,4})(?:v(\d))?\s*$").unwrap(),
        version: Regex::new(r"(?i)\bv(\d)\b").unwrap(),
        year: Regex::new(r"\b(19|20)\d{2}\b").unwrap(),
        season_word: Regex::new(r"(?i)\b(?:season|s)[ ._-]?(\d{1,2})\b").unwrap(),
    })
}

fn clean_title(s: &str) -> String {
    let t = s.replace(['.', '_'], " ");
    let t = t.trim_matches(|c: char| c == '-' || c == ' ' || c == '[' || c == '(' || c == '~');
    t.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Parse a file stem like `[Group] Show - 05 [1080p]`, `Show.S01E05.1080p`, `Show 1x05`, `Show.05.v2`.
pub fn parse_name(file_name: &str) -> ParsedName {
    let p = patterns();
    let stem = Path::new(file_name).file_stem().and_then(|s| s.to_str()).unwrap_or(file_name);
    let mut out = ParsedName::default();
    let mut s = stem.to_string();
    if let Some(c) = p.group.captures(&s) {
        out.group = Some(c[1].trim().to_string());
        s = s[c.get(0).unwrap().end()..].to_string();
    }
    s = p.brackets.replace_all(&s, " ").to_string();
    let dotted = s.replace(['.', '_'], " ");

    if let Some(c) = p.sxe.captures(&dotted) {
        out.season = c[1].parse().ok();
        out.episode = c[2].parse().ok();
        out.episode_end = c.get(3).and_then(|m| m.as_str().parse().ok());
        out.title = clean_title(&dotted[..c.get(0).unwrap().start()]);
        if out.season == Some(0) {
            out.special = true;
        }
    } else if let Some(c) = p.nxn.captures(&dotted) {
        out.season = c[1].parse().ok();
        out.episode = c[2].parse().ok();
        out.title = clean_title(&dotted[..c.get(0).unwrap().start()]);
    } else if let Some(c) = p.special.captures(&dotted).filter(|c| c.get(0).unwrap().start() > 0) {
        out.special = true;
        out.episode = c.get(2).and_then(|m| m.as_str().parse().ok()).or(Some(1.0));
        out.title = clean_title(&dotted[..c.get(0).unwrap().start()]);
    } else if let Some(c) = p.ep_word.captures(&dotted) {
        out.episode = c[1].parse().ok();
        out.title = clean_title(&dotted[..c.get(0).unwrap().start()]);
    } else {
        let denoised = p.noise.replace_all(&dotted, " ").to_string();
        let denoised = denoised.split_whitespace().collect::<Vec<_>>().join(" ");
        // A trailing "v2" is a release version, not part of the title.
        let ver = p.version.captures(&denoised).and_then(|c| c[1].parse::<u32>().ok());
        let denoised = p.version.replace_all(&denoised, " ").split_whitespace().collect::<Vec<_>>().join(" ");
        out.version = ver;
        if let Some(c) = p.dash_num.captures(&format!("{denoised} ")) {
            out.episode = c[1].parse().ok();
            out.version = c.get(2).and_then(|m| m.as_str().parse().ok()).or(out.version);
            out.title = clean_title(&denoised[..c.get(0).unwrap().start().min(denoised.len())]);
        } else if let Some(c) = p.trailing_num.captures(&denoised).filter(|c| {
            // A bare 4-digit year at the end is a movie, not episode 2026.
            !p.year.is_match(&c[1])
        }) {
            out.episode = c[1].parse().ok();
            out.version = c.get(2).and_then(|m| m.as_str().parse().ok()).or(out.version);
            out.title = clean_title(&denoised[..c.get(0).unwrap().start()]);
        } else {
            out.title = clean_title(&denoised);
        }
    }
    if out.version.is_none() {
        out.version = p.version.captures(&dotted).and_then(|c| c[1].parse().ok());
    }
    // Strip trailing year/noise from titles: "Show 2019" stays (it is part of many titles), noise does not.
    out.title = clean_title(&p.noise.replace_all(&out.title, " "));
    if out.title.is_empty() {
        out.title = clean_title(stem);
    }
    out
}

/// Season number implied by a folder name like `Season 2` or `S02`.
pub fn folder_season(dir: &Path) -> Option<u32> {
    let name = dir.file_name()?.to_str()?;
    patterns().season_word.captures(name).and_then(|c| c[1].parse().ok())
}

#[derive(Debug, Clone)]
pub struct Episode {
    pub path: PathBuf,
    pub parsed: ParsedName,
}

#[derive(Debug, Clone)]
pub enum SeriesItem {
    Episode(Episode),
    /// Visible marker for a hole in the numbering (SPEC §5 "gap marker").
    Gap { season: Option<u32>, from: f32, to: f32 },
}

#[derive(Debug, Clone, Default)]
pub struct Series {
    pub title: String,
    pub key: String,
    pub items: Vec<SeriesItem>,
}

impl Series {
    pub fn files(&self) -> Vec<PathBuf> {
        self.items
            .iter()
            .filter_map(|i| match i {
                SeriesItem::Episode(e) => Some(e.path.clone()),
                _ => None,
            })
            .collect()
    }
}

fn list_media(dir: &Path) -> Vec<PathBuf> {
    let Ok(rd) = std::fs::read_dir(dir) else { return vec![] };
    rd.filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.is_file() && is_media(p))
        .collect()
}

/// Build the series a file belongs to by scanning its folder and sibling `Season N` folders.
pub fn detect_series(file: &Path) -> Series {
    let dir = file.parent().unwrap_or(Path::new("."));
    let opened = parse_name(&file.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default());
    let key = opened.key();
    let mut files = list_media(dir);
    // Sibling season folders: ../Season 1, ../Season 2 ...
    if folder_season(dir).is_some() {
        if let Some(parent) = dir.parent() {
            if let Ok(rd) = std::fs::read_dir(parent) {
                for e in rd.flatten() {
                    let p = e.path();
                    if p.is_dir() && p != dir && folder_season(&p).is_some() {
                        files.extend(list_media(&p));
                    }
                }
            }
        }
    }
    let mut eps: Vec<Episode> = files
        .into_iter()
        .map(|path| {
            let mut parsed = parse_name(&path.file_name().unwrap().to_string_lossy());
            if parsed.season.is_none() && !parsed.special && parsed.episode.is_some() {
                parsed.season = path.parent().and_then(folder_season);
            }
            Episode { path, parsed }
        })
        .collect();
    // Keep only the same show. If titles are unparseable, fall back to the whole folder in natural order.
    if !key.is_empty() && opened.episode.is_some() {
        eps.retain(|e| e.parsed.key() == key || e.path == file);
    } else {
        eps.retain(|e| e.path.parent() == Some(dir));
    }
    let has_numbers = eps.iter().filter(|e| e.parsed.episode.is_some()).count() * 2 > eps.len();
    if has_numbers {
        eps.sort_by(|a, b| {
            let sa = if a.parsed.special { 9999 } else { a.parsed.season.unwrap_or(1) };
            let sb = if b.parsed.special { 9999 } else { b.parsed.season.unwrap_or(1) };
            sa.cmp(&sb)
                .then(a.parsed.episode.unwrap_or(f32::MAX).total_cmp(&b.parsed.episode.unwrap_or(f32::MAX)))
                .then(b.parsed.version.unwrap_or(1).cmp(&a.parsed.version.unwrap_or(1)))
                .then_with(|| natural_cmp(&a.path.to_string_lossy(), &b.path.to_string_lossy()))
        });
        // Drop older versions of the same episode (v2 replaces v1).
        eps.dedup_by(|b, a| {
            a.parsed.season == b.parsed.season && a.parsed.episode == b.parsed.episode && a.parsed.special == b.parsed.special && b.path != file
        });
    } else {
        eps.sort_by(|a, b| natural_cmp(&a.path.to_string_lossy(), &b.path.to_string_lossy()));
    }
    let mut items = Vec::new();
    let mut prev: Option<(Option<u32>, f32, bool)> = None;
    for e in eps {
        if let (Some((ps, pe, psp)), Some(ep)) = (prev, e.parsed.episode) {
            let end = e.parsed.episode_end.unwrap_or(ep);
            if has_numbers && !psp && !e.parsed.special && ps == e.parsed.season && ep.fract() == 0.0 && ep - pe > 1.0 {
                items.push(SeriesItem::Gap { season: ps, from: pe + 1.0, to: ep - 1.0 });
            }
            prev = Some((e.parsed.season, end, e.parsed.special));
        } else if let Some(ep) = e.parsed.episode {
            prev = Some((e.parsed.season, e.parsed.episode_end.unwrap_or(ep), e.parsed.special));
        }
        items.push(SeriesItem::Episode(e));
    }
    Series { title: if opened.title.is_empty() { dir.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default() } else { opened.title.clone() }, key, items }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn natural_order() {
        let mut v = vec!["Ep 10", "Ep 2", "ep 1", "Ep 02b", "Ep 100"];
        v.sort_by(|a, b| natural_cmp(a, b));
        assert_eq!(v, vec!["ep 1", "Ep 2", "Ep 02b", "Ep 10", "Ep 100"]);
    }

    #[test]
    fn sxe() {
        let p = parse_name("Tidewater.S01E05.The.Long.Reflection.1080p.WEB-DL.x265.mkv");
        assert_eq!(p.title, "Tidewater");
        assert_eq!(p.season, Some(1));
        assert_eq!(p.episode, Some(5.0));
        assert_eq!(p.label(), "S01E05");
    }

    #[test]
    fn multi_episode() {
        let p = parse_name("Show S02E05-E06 720p.mkv");
        assert_eq!((p.season, p.episode, p.episode_end), (Some(2), Some(5.0), Some(6.0)));
    }

    #[test]
    fn one_x() {
        let p = parse_name("Show Name 1x05 - Title.avi");
        assert_eq!((p.title.as_str(), p.season, p.episode), ("Show Name", Some(1), Some(5.0)));
    }

    #[test]
    fn fansub() {
        let p = parse_name("[Kelp] Tidewater - 05 (1080p HEVC 10bit) [A1B2C3].mkv");
        assert_eq!(p.group.as_deref(), Some("Kelp"));
        assert_eq!(p.title, "Tidewater");
        assert_eq!(p.episode, Some(5.0));
    }

    #[test]
    fn fansub_version() {
        let p = parse_name("[Group] Some Show - 12v2 [720p].mkv");
        assert_eq!(p.title, "Some Show");
        assert_eq!(p.episode, Some(12.0));
        assert_eq!(p.version, Some(2));
    }

    #[test]
    fn dotted_number() {
        let p = parse_name("Show.05.v2.mkv");
        assert_eq!(p.title, "Show");
        assert_eq!(p.episode, Some(5.0));
        assert_eq!(p.version, Some(2));
    }

    #[test]
    fn specials() {
        let p = parse_name("[G] Show - OVA 2 [1080p].mkv");
        assert!(p.special);
        assert_eq!(p.episode, Some(2.0));
        assert_eq!(p.title, "Show");
        let s = parse_name("Show.S00E01.mkv");
        assert!(s.special);
    }

    #[test]
    fn movie_year_is_not_episode() {
        let p = parse_name("Low.Orbit.Diner.2026.2160p.HDR.mkv");
        assert_eq!(p.episode, None);
        assert_eq!(p.title, "Low Orbit Diner 2026");
    }

    #[test]
    fn episode_word() {
        let p = parse_name("Show Episode 7.mp4");
        assert_eq!(p.episode, Some(7.0));
        assert_eq!(p.title, "Show");
    }

    #[test]
    fn folder_detect() {
        let dir = std::env::temp_dir().join(format!("xen-series-{}", std::process::id()));
        let s1 = dir.join("Season 1");
        std::fs::create_dir_all(&s1).unwrap();
        for n in ["Show - 01.mkv", "Show - 02.mkv", "Show - 10.mkv", "Show - 04.mkv", "Other - 01.mkv", "notes.txt"] {
            std::fs::write(s1.join(n), b"x").unwrap();
        }
        let s = detect_series(&s1.join("Show - 02.mkv"));
        let names: Vec<String> = s
            .items
            .iter()
            .map(|i| match i {
                SeriesItem::Episode(e) => e.path.file_name().unwrap().to_string_lossy().into_owned(),
                SeriesItem::Gap { from, to, .. } => format!("gap {from}-{to}"),
            })
            .collect();
        assert_eq!(names, vec!["Show - 01.mkv", "Show - 02.mkv", "gap 3-3", "Show - 04.mkv", "gap 5-9", "Show - 10.mkv"]);
        std::fs::remove_dir_all(&dir).ok();
    }
}
