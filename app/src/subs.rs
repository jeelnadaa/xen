//! Subtitle files: decode, parse, convert, shift, and two-point sync (SPEC §7).
//!
//! Rendering is done by mpv/libass. This module only handles the *file* side:
//! timing edits that must be saved, conversions and the sync maths.

use regex::Regex;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Format {
    Srt,
    Vtt,
    Ass,
    Txt,
}

impl Format {
    pub fn from_path(p: &Path) -> Option<Format> {
        match p.extension()?.to_str()?.to_ascii_lowercase().as_str() {
            "srt" => Some(Format::Srt),
            "vtt" => Some(Format::Vtt),
            "ass" | "ssa" => Some(Format::Ass),
            "txt" => Some(Format::Txt),
            _ => None,
        }
    }
    pub fn ext(self) -> &'static str {
        match self {
            Format::Srt => "srt",
            Format::Vtt => "vtt",
            Format::Ass => "ass",
            Format::Txt => "txt",
        }
    }
    pub const ALL: [Format; 4] = [Format::Srt, Format::Ass, Format::Vtt, Format::Txt];
}

#[derive(Debug, Clone, PartialEq)]
pub struct Cue {
    /// Seconds.
    pub start: f64,
    pub end: f64,
    /// Plain text with `\n` line breaks (ASS: raw text field incl. override tags).
    pub text: String,
    /// ASS only: the Dialogue fields before Text (Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect).
    pub ass_fields: Option<Vec<String>>,
}

impl Cue {
    pub fn plain(&self) -> String {
        if self.ass_fields.is_some() {
            strip_ass_tags(&self.text)
        } else {
            strip_html(&self.text)
        }
    }
}

#[derive(Debug, Clone)]
pub struct SubFile {
    pub format: Format,
    pub cues: Vec<Cue>,
    /// ASS header (everything before `[Events]` content lines), kept verbatim.
    pub ass_header: Option<String>,
    /// Encoding detected when reading.
    pub encoding: String,
}

/// Decode bytes with BOM sniffing, then UTF-8, then a statistical guess (Shift-JIS, GBK, Big5, EUC-KR, Windows-125x...).
pub fn decode(bytes: &[u8], forced: Option<&str>) -> (String, String) {
    if let Some(label) = forced {
        if let Some(enc) = encoding_rs::Encoding::for_label(label.as_bytes()) {
            let (s, _, _) = enc.decode(bytes);
            return (s.into_owned(), enc.name().to_string());
        }
    }
    if let Some((enc, bom)) = encoding_rs::Encoding::for_bom(bytes) {
        let (s, _) = enc.decode_without_bom_handling(&bytes[bom..]);
        return (s.into_owned(), enc.name().to_string());
    }
    if let Ok(s) = std::str::from_utf8(bytes) {
        return (s.to_string(), "UTF-8".into());
    }
    let mut det = chardetng::EncodingDetector::new(chardetng::Iso2022JpDetection::Allow);
    det.feed(bytes, true);
    let enc = det.guess(None, chardetng::Utf8Detection::Allow);
    let (s, _, _) = enc.decode(bytes);
    (s.into_owned(), enc.name().to_string())
}

fn ts_re() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(r"(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})").unwrap()
    })
}

fn hmsm(h: Option<&str>, m: &str, s: &str, ms: &str) -> f64 {
    let h: f64 = h.and_then(|x| x.parse().ok()).unwrap_or(0.0);
    let m: f64 = m.parse().unwrap_or(0.0);
    let s: f64 = s.parse().unwrap_or(0.0);
    let frac: f64 = format!("0.{ms:0<3}").parse().unwrap_or(0.0);
    h * 3600.0 + m * 60.0 + s + frac
}

fn parse_srt_like(text: &str) -> Vec<Cue> {
    let mut cues = Vec::new();
    let text = text.replace("\r\n", "\n").replace('\r', "\n");
    for block in text.split("\n\n") {
        let mut lines = block.lines().peekable();
        let mut found = None;
        let mut body = Vec::new();
        for line in lines.by_ref() {
            if found.is_none() {
                if let Some(c) = ts_re().captures(line) {
                    found = Some((
                        hmsm(c.get(1).map(|m| m.as_str()), &c[2], &c[3], &c[4]),
                        hmsm(c.get(5).map(|m| m.as_str()), &c[6], &c[7], &c[8]),
                    ));
                }
            } else {
                body.push(line);
            }
        }
        if let Some((start, end)) = found {
            cues.push(Cue { start, end, text: body.join("\n"), ass_fields: None });
        }
    }
    cues
}

pub fn ass_time(t: &str) -> Option<f64> {
    let mut it = t.trim().split(':');
    let h: f64 = it.next()?.parse().ok()?;
    let m: f64 = it.next()?.parse().ok()?;
    let s: f64 = it.next()?.parse().ok()?;
    Some(h * 3600.0 + m * 60.0 + s)
}

fn fmt_ass_time(t: f64) -> String {
    let cs = (t.max(0.0) * 100.0).round() as u64;
    format!("{}:{:02}:{:02}.{:02}", cs / 360000, (cs / 6000) % 60, (cs / 100) % 60, cs % 100)
}

fn fmt_srt_time(t: f64, sep: char) -> String {
    let ms = (t.max(0.0) * 1000.0).round() as u64;
    format!("{:02}:{:02}:{:02}{sep}{:03}", ms / 3_600_000, (ms / 60_000) % 60, (ms / 1000) % 60, ms % 1000)
}

pub fn parse(text: &str, format: Format) -> SubFile {
    match format {
        Format::Ass => parse_ass(text),
        Format::Srt | Format::Vtt => SubFile { format, cues: parse_srt_like(text), ass_header: None, encoding: String::new() },
        Format::Txt => SubFile {
            format,
            cues: text
                .lines()
                .enumerate()
                .map(|(i, l)| Cue { start: i as f64 * 3.0, end: i as f64 * 3.0 + 2.9, text: l.to_string(), ass_fields: None })
                .collect(),
            ass_header: None,
            encoding: String::new(),
        },
    }
}

fn parse_ass(text: &str) -> SubFile {
    let text = text.replace("\r\n", "\n");
    let mut header = String::new();
    let mut cues = Vec::new();
    let mut in_events = false;
    let mut format_fields: Vec<String> = vec![];
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.eq_ignore_ascii_case("[events]") {
            in_events = true;
            header.push_str(line);
            header.push('\n');
            continue;
        }
        if in_events && trimmed.to_ascii_lowercase().starts_with("format:") {
            format_fields = trimmed[7..].split(',').map(|s| s.trim().to_ascii_lowercase()).collect();
            header.push_str(line);
            header.push('\n');
            continue;
        }
        if in_events && trimmed.starts_with("Dialogue:") {
            let n = format_fields.len().max(10);
            let rest = trimmed["Dialogue:".len()..].trim_start();
            let parts: Vec<&str> = rest.splitn(n, ',').collect();
            if parts.len() < n {
                continue;
            }
            let idx = |name: &str, def: usize| format_fields.iter().position(|f| f == name).unwrap_or(def);
            let (si, ei) = (idx("start", 1), idx("end", 2));
            let (Some(start), Some(end)) = (ass_time(parts[si]), ass_time(parts[ei])) else { continue };
            cues.push(Cue {
                start,
                end,
                text: parts[n - 1].to_string(),
                ass_fields: Some(parts[..n - 1].iter().map(|s| s.to_string()).collect()),
            });
            continue;
        }
        if !in_events || !trimmed.starts_with("Comment:") {
            if !in_events {
                header.push_str(line);
                header.push('\n');
            }
        }
    }
    if format_fields.is_empty() {
        header.push_str("Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n");
    }
    SubFile { format: Format::Ass, cues, ass_header: Some(header), encoding: String::new() }
}

pub fn read(path: &Path, forced_encoding: Option<&str>) -> Result<SubFile, String> {
    let format = Format::from_path(path).ok_or("Only SRT, VTT, ASS/SSA and TXT can be edited")?;
    let bytes = std::fs::read(path).map_err(|e| format!("Can't read {}: {e}", path.display()))?;
    let (text, enc) = decode(&bytes, forced_encoding);
    let mut f = parse(&text, format);
    f.encoding = enc;
    if f.cues.is_empty() {
        return Err("No subtitle lines found. The file may be damaged or in another format.".into());
    }
    Ok(f)
}

pub fn strip_ass_tags(s: &str) -> String {
    static R: OnceLock<Regex> = OnceLock::new();
    let r = R.get_or_init(|| Regex::new(r"\{[^}]*\}").unwrap());
    r.replace_all(s, "").replace("\\N", "\n").replace("\\n", "\n").replace("\\h", " ")
}

fn strip_html(s: &str) -> String {
    static R: OnceLock<Regex> = OnceLock::new();
    let r = R.get_or_init(|| Regex::new(r"</?[a-zA-Z][^>]*>").unwrap());
    r.replace_all(s, "").to_string()
}

fn srt_to_ass_text(s: &str) -> String {
    let t = s
        .replace("<i>", "{\\i1}")
        .replace("</i>", "{\\i0}")
        .replace("<b>", "{\\b1}")
        .replace("</b>", "{\\b0}")
        .replace("<u>", "{\\u1}")
        .replace("</u>", "{\\u0}");
    strip_html(&t).replace('\n', "\\N")
}

fn ass_to_srt_text(s: &str) -> String {
    let t = s.replace("{\\i1}", "<i>").replace("{\\i0}", "</i>").replace("{\\b1}", "<b>").replace("{\\b0}", "</b>");
    strip_ass_tags(&t)
}

const DEFAULT_ASS_HEADER: &str = "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nScaledBorderAndShadow: yes\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,64,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,3,1,2,60,60,50,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";

pub fn serialize(f: &SubFile, format: Format) -> String {
    let mut out = String::new();
    match format {
        Format::Srt => {
            for (i, c) in f.cues.iter().enumerate() {
                let text = if c.ass_fields.is_some() { ass_to_srt_text(&c.text) } else { c.text.clone() };
                out.push_str(&format!("{}\n{} --> {}\n{}\n\n", i + 1, fmt_srt_time(c.start, ','), fmt_srt_time(c.end, ','), text));
            }
        }
        Format::Vtt => {
            out.push_str("WEBVTT\n\n");
            for c in &f.cues {
                let text = if c.ass_fields.is_some() { ass_to_srt_text(&c.text) } else { c.text.clone() };
                out.push_str(&format!("{} --> {}\n{}\n\n", fmt_srt_time(c.start, '.'), fmt_srt_time(c.end, '.'), text));
            }
        }
        Format::Ass => {
            let header = f.ass_header.clone().unwrap_or_else(|| DEFAULT_ASS_HEADER.to_string());
            out.push_str(&header);
            if !header.ends_with('\n') {
                out.push('\n');
            }
            for c in &f.cues {
                match &c.ass_fields {
                    Some(fields) => {
                        let mut fields = fields.clone();
                        if fields.len() > 2 {
                            fields[1] = fmt_ass_time(c.start);
                            fields[2] = fmt_ass_time(c.end);
                        }
                        out.push_str(&format!("Dialogue: {},{}\n", fields.join(","), c.text));
                    }
                    None => out.push_str(&format!(
                        "Dialogue: 0,{},{},Default,,0,0,0,,{}\n",
                        fmt_ass_time(c.start),
                        fmt_ass_time(c.end),
                        srt_to_ass_text(&c.text)
                    )),
                }
            }
        }
        Format::Txt => {
            for c in &f.cues {
                out.push_str(&c.plain().replace('\n', " "));
                out.push('\n');
            }
        }
    }
    out
}

/// `new_time = a * old_time + b`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Transform {
    pub a: f64,
    pub b: f64,
}

impl Transform {
    pub const IDENTITY: Transform = Transform { a: 1.0, b: 0.0 };
    pub fn apply(&self, t: f64) -> f64 {
        self.a * t + self.b
    }
    /// One pair: constant offset. Two pairs: offset and drift.
    /// Each pair is (subtitle time as written, voice time in the video).
    pub fn from_pairs(a: (f64, f64), b: Option<(f64, f64)>) -> Result<Transform, String> {
        match b {
            None => Ok(Transform { a: 1.0, b: a.1 - a.0 }),
            Some(b) => {
                if (b.0 - a.0).abs() < 1.0 {
                    return Err("Pick two subtitle lines at least a second apart, ideally one early and one late.".into());
                }
                let scale = (b.1 - a.1) / (b.0 - a.0);
                Ok(Transform { a: scale, b: a.1 - scale * a.0 })
            }
        }
    }
    /// Plain-language warning when the result looks wrong (SPEC §7 "warns if unreasonable").
    pub fn sanity(&self) -> Option<String> {
        if self.a <= 0.0 {
            Some("The marks are in the wrong order: this would play the subtitles backwards.".into())
        } else if (self.a - 1.0).abs() > 0.1 {
            Some(format!("This stretches timing by {:.1}%. Usual frame-rate fixes are about 4%. Check the marks.", (self.a - 1.0) * 100.0))
        } else if self.b.abs() > 600.0 {
            Some("This shifts subtitles by more than 10 minutes. Is this the right subtitle file?".into())
        } else {
            None
        }
    }
    /// Common frame-rate conversions.
    pub fn fps(from: f64, to: f64) -> Transform {
        Transform { a: from / to, b: 0.0 }
    }
    pub fn describe(&self) -> String {
        if (self.a - 1.0).abs() < 1e-9 {
            format!("new = old {} {:.3} s", if self.b < 0.0 { "−" } else { "+" }, self.b.abs())
        } else {
            format!("new = {:.6} × old {} {:.3} s", self.a, if self.b < 0.0 { "−" } else { "+" }, self.b.abs())
        }
    }
}

fn scale_ass_tags(text: &str, a: f64) -> String {
    if (a - 1.0).abs() < 1e-9 {
        return text.to_string();
    }
    static R: OnceLock<Regex> = OnceLock::new();
    let r = R.get_or_init(|| Regex::new(r"\\(kf|ko|k|K|t|move|fade|fad)(\(?)([0-9.,\-\s]*)").unwrap());
    r.replace_all(text, |c: &regex::Captures| {
        let tag = &c[1];
        let paren = &c[2];
        let nums: Vec<&str> = c[3].split(',').collect();
        let sc = |s: &str| -> String {
            match s.trim().parse::<f64>() {
                Ok(v) => format!("{}", (v * a).round() as i64),
                Err(_) => s.to_string(),
            }
        };
        let scaled: Vec<String> = match tag {
            "k" | "K" | "kf" | "ko" => nums.iter().map(|n| sc(n)).collect(),
            "t" if nums.len() >= 3 => nums.iter().enumerate().map(|(i, n)| if i < 2 && n.trim().parse::<f64>().is_ok() && !n.contains('.') { sc(n) } else { n.to_string() }).collect(),
            "move" if nums.len() == 6 => nums.iter().enumerate().map(|(i, n)| if i >= 4 { sc(n) } else { n.to_string() }).collect(),
            "fad" => nums.iter().map(|n| sc(n)).collect(),
            "fade" if nums.len() == 7 => nums.iter().enumerate().map(|(i, n)| if i >= 3 { sc(n) } else { n.to_string() }).collect(),
            _ => nums.iter().map(|n| n.to_string()).collect(),
        };
        format!("\\{tag}{paren}{}", scaled.join(","))
    })
    .to_string()
}

pub fn apply_transform(f: &SubFile, t: Transform) -> SubFile {
    let mut out = f.clone();
    for c in &mut out.cues {
        c.start = t.apply(c.start).max(0.0);
        c.end = t.apply(c.end).max(c.start);
        if c.ass_fields.is_some() {
            c.text = scale_ass_tags(&c.text, t.a);
        }
    }
    out
}

/// Write next to the original. Overwrite keeps a `.bak` first (SPEC §7, §14).
pub fn save(f: &SubFile, original: &Path, mode: SaveMode) -> Result<PathBuf, String> {
    let target = match mode {
        SaveMode::NewFile(fmt) => {
            let stem = original.file_stem().unwrap_or_default().to_string_lossy();
            original.with_file_name(format!("{stem}.synced.{}", fmt.ext()))
        }
        SaveMode::Overwrite => {
            let bak = original.with_extension(format!("{}.bak", original.extension().unwrap_or_default().to_string_lossy()));
            std::fs::copy(original, &bak).map_err(|e| format!("Couldn't make a backup: {e}"))?;
            original.to_path_buf()
        }
        SaveMode::Convert(fmt) => original.with_extension(fmt.ext()),
    };
    let fmt = match mode {
        SaveMode::NewFile(f) | SaveMode::Convert(f) => f,
        SaveMode::Overwrite => f.format,
    };
    let tmp = target.with_extension("xen-tmp");
    std::fs::write(&tmp, serialize(f, fmt)).map_err(|e| format!("Couldn't write {}: {e}", target.display()))?;
    std::fs::rename(&tmp, &target).map_err(|e| format!("Couldn't save {}: {e}", target.display()))?;
    Ok(target)
}

#[derive(Debug, Clone, Copy)]
pub enum SaveMode {
    NewFile(Format),
    Overwrite,
    Convert(Format),
}

/// External subtitles that belong to a video: same stem, optional `.lang` / `.forced` suffix,
/// in the same folder or `Subs/`, `Subtitles/` (SPEC §7 auto-load).
pub fn find_external(video: &Path) -> Vec<(PathBuf, Option<String>)> {
    let Some(dir) = video.parent() else { return vec![] };
    let stem = video.file_stem().unwrap_or_default().to_string_lossy().to_lowercase();
    let mut out = vec![];
    for d in [dir.to_path_buf(), dir.join("Subs"), dir.join("Subtitles"), dir.join("subs")] {
        let Ok(rd) = std::fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if !crate::series::has_ext(&p, crate::series::SUB_EXTS) {
                continue;
            }
            let name = p.file_stem().unwrap_or_default().to_string_lossy().to_lowercase();
            if name == stem || name.starts_with(&format!("{stem}.")) || (d != dir && name.contains(&stem)) {
                let lang = name.strip_prefix(&format!("{stem}.")).map(|s| s.split('.').next().unwrap_or("").to_string()).filter(|s| !s.is_empty());
                out.push((p, lang));
            }
        }
    }
    out.sort();
    out.dedup();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const SRT: &str = "1\n00:00:01,000 --> 00:00:02,500\nHello <i>there</i>\n\n2\n00:01:00,000 --> 00:01:03,000\nSecond\nline\n";

    #[test]
    fn srt_roundtrip() {
        let f = parse(SRT, Format::Srt);
        assert_eq!(f.cues.len(), 2);
        assert_eq!(f.cues[0].start, 1.0);
        assert_eq!(f.cues[1].text, "Second\nline");
        let again = parse(&serialize(&f, Format::Srt), Format::Srt);
        assert_eq!(again.cues, f.cues);
    }

    #[test]
    fn convert_srt_ass_srt() {
        let f = parse(SRT, Format::Srt);
        let ass = serialize(&f, Format::Ass);
        assert!(ass.contains("Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,Hello {\\i1}there{\\i0}"));
        let back = parse(&ass, Format::Ass);
        assert_eq!(back.cues.len(), 2);
        let srt = serialize(&back, Format::Srt);
        assert!(srt.contains("Hello <i>there</i>"));
    }

    #[test]
    fn vtt_parse() {
        let f = parse("WEBVTT\n\n00:01.000 --> 00:02.000\nShort form\n", Format::Vtt);
        assert_eq!(f.cues[0].start, 1.0);
    }

    #[test]
    fn two_point_sync_fixes_drift() {
        // Subtitles made for 25 fps, video is 23.976: times drift and start 2 s late.
        let truth = |t: f64| t * 25.0 / 23.976 - 2.0;
        let t = Transform::from_pairs((100.0, truth(100.0)), Some((2000.0, truth(2000.0)))).unwrap();
        for x in [0.0, 500.0, 1234.5, 2400.0] {
            assert!((t.apply(x) - truth(x)).abs() < 1e-6);
        }
        assert!(t.sanity().is_none());
        let one = Transform::from_pairs((10.0, 12.5), None).unwrap();
        assert_eq!(one, Transform { a: 1.0, b: 2.5 });
    }

    #[test]
    fn sanity_flags_reversed_marks() {
        let t = Transform::from_pairs((100.0, 500.0), Some((200.0, 100.0))).unwrap();
        assert!(t.sanity().is_some());
        assert!(Transform::from_pairs((1.0, 1.0), Some((1.2, 2.0))).is_err());
    }

    #[test]
    fn ass_karaoke_scales() {
        let s = scale_ass_tags("{\\k50}Ka{\\kf100}ra{\\move(0,0,10,10,0,1000)}", 2.0);
        assert_eq!(s, "{\\k100}Ka{\\kf200}ra{\\move(0,0,10,10,0,2000)}");
    }

    #[test]
    fn decode_shift_jis() {
        let (enc_bytes, _, _) = encoding_rs::SHIFT_JIS.encode("じゃあ誰が灯りを守ってるの？ これは日本語の字幕ファイルです。");
        let (s, name) = decode(&enc_bytes, None);
        assert!(s.contains("灯り"), "{name}: {s}");
    }
}
