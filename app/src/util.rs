//! Small shared helpers.

/// `83.5` → `1:23`, `3725` → `1:02:05`.
pub fn fmt_time(t: f64) -> String {
    if !t.is_finite() {
        return "--:--".into();
    }
    let neg = t < 0.0;
    let s = t.abs().floor() as u64;
    let (h, m, sec) = (s / 3600, (s / 60) % 60, s % 60);
    let body = if h > 0 { format!("{h}:{m:02}:{sec:02}") } else { format!("{m}:{sec:02}") };
    if neg { format!("-{body}") } else { body }
}

/// Parse "1:23:45", "83m", "90s", "1h20m", "45" (seconds) → seconds.
pub fn parse_time(s: &str) -> Option<f64> {
    let s = s.trim().to_lowercase();
    if s.is_empty() {
        return None;
    }
    if s.contains(':') {
        let mut total = 0.0;
        for part in s.split(':') {
            total = total * 60.0 + part.trim().parse::<f64>().ok()?;
        }
        return Some(total);
    }
    if s.chars().any(|c| matches!(c, 'h' | 'm' | 's')) {
        let mut total = 0.0;
        let mut num = String::new();
        for c in s.chars() {
            match c {
                '0'..='9' | '.' => num.push(c),
                'h' | 'm' | 's' => {
                    let v: f64 = num.parse().ok()?;
                    total += v * match c { 'h' => 3600.0, 'm' => 60.0, _ => 1.0 };
                    num.clear();
                }
                ' ' => {}
                _ => return None,
            }
        }
        if !num.is_empty() {
            total += num.parse::<f64>().ok()?;
        }
        return Some(total);
    }
    s.parse().ok()
}

pub fn fmt_bytes(b: u64) -> String {
    let b = b as f64;
    if b >= 1e9 {
        format!("{:.1} GB", b / 1e9)
    } else if b >= 1e6 {
        format!("{:.1} MB", b / 1e6)
    } else if b >= 1e3 {
        format!("{:.0} KB", b / 1e3)
    } else {
        format!("{b} B")
    }
}

/// Open a folder or URL with the OS.
pub fn open_external(target: &str) {
    #[cfg(windows)]
    let _ = std::process::Command::new("explorer").arg(target).spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(target).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = std::process::Command::new("xdg-open").arg(target).spawn();
}

/// Reveal a file in the file manager.
pub fn reveal(path: &std::path::Path) {
    #[cfg(windows)]
    let _ = std::process::Command::new("explorer").arg(format!("/select,{}", path.display())).spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg("-R").arg(path).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    if let Some(d) = path.parent() {
        let _ = std::process::Command::new("xdg-open").arg(d).spawn();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn times() {
        assert_eq!(fmt_time(83.9), "1:23");
        assert_eq!(fmt_time(3725.0), "1:02:05");
        assert_eq!(parse_time("1:23:45"), Some(5025.0));
        assert_eq!(parse_time("83m"), Some(4980.0));
        assert_eq!(parse_time("1h20m5s"), Some(4805.0));
        assert_eq!(parse_time("45"), Some(45.0));
        assert_eq!(parse_time("abc"), None);
    }
}
