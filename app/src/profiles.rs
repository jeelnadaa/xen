//! Profiles (SPEC §11): named bundles of settings that can auto-apply by condition.

use crate::config::{Profile, Settings};
use std::collections::BTreeMap;

pub fn default_profiles() -> Vec<Profile> {
    let p = |name: &str, set: &[(&str, &str)]| Profile {
        name: name.into(),
        enabled: true,
        set: set.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect::<BTreeMap<_, _>>(),
        ..Profile::default()
    };
    vec![
        Profile {
            when_path_contains: "anime".into(),
            ..p("Anime", &[("upscaling.preset", "\"anime\""), ("framegen.content", "\"animation\"")])
        },
        p("Movies", &[("upscaling.preset", "\"quality\""), ("video.deband", "false")]),
        Profile {
            when_on_battery: true,
            ..p("Low Power", &[("upscaling.preset", "\"light\""), ("framegen.enabled", "false"), ("video.hwdec", "\"auto\"")])
        },
        Profile { when_stream: true, ..p("Streaming", &[("streaming.cache_mb", "500")]) },
    ]
}

pub struct MediaFacts<'a> {
    pub path: &'a str,
    pub height: u32,
    pub fps: f64,
    pub stream: bool,
    pub hdr: bool,
    pub on_battery: bool,
}

pub fn matches(p: &Profile, f: &MediaFacts) -> bool {
    if !p.enabled {
        return false;
    }
    let has_condition = !p.when_path_contains.is_empty()
        || !p.when_name_matches.is_empty()
        || p.when_height_below > 0
        || p.when_fps_below > 0.0
        || p.when_stream
        || p.when_hdr
        || p.when_on_battery;
    if !has_condition {
        return false;
    }
    let lower = f.path.to_lowercase();
    (p.when_path_contains.is_empty() || lower.contains(&p.when_path_contains.to_lowercase()))
        && (p.when_name_matches.is_empty() || regex::Regex::new(&p.when_name_matches).map(|r| r.is_match(f.path)).unwrap_or(false))
        && (p.when_height_below == 0 || (f.height > 0 && f.height < p.when_height_below))
        && (p.when_fps_below <= 0.0 || (f.fps > 0.0 && f.fps < p.when_fps_below))
        && (!p.when_stream || f.stream)
        && (!p.when_hdr || f.hdr)
        && (!p.when_on_battery || f.on_battery)
}

/// Apply a profile's `section.key = value` overrides to a copy of the settings.
pub fn apply(base: &Settings, p: &Profile) -> Result<Settings, String> {
    let mut v = toml::Value::try_from(base).map_err(|e| e.to_string())?;
    for (k, raw) in &p.set {
        let (section, key) = k.split_once('.').ok_or_else(|| format!("{}: '{k}' must look like section.key", p.name))?;
        let value: toml::Value = toml::from_str::<toml::Table>(&format!("x = {raw}"))
            .map_err(|e| format!("{}: {k} = {raw}: {}", p.name, e.message()))?
            .remove("x")
            .unwrap();
        let table = v
            .get_mut(section)
            .and_then(|t| t.as_table_mut())
            .ok_or_else(|| format!("{}: unknown section '{section}'", p.name))?;
        if !table.contains_key(key) {
            return Err(format!("{}: unknown setting '{k}'", p.name));
        }
        table.insert(key.to_string(), value);
    }
    v.try_into().map_err(|e: toml::de::Error| format!("{}: {}", p.name, e.message()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn anime_profile_applies() {
        let s = Settings::default();
        let anime = &s.profiles[0];
        let f = MediaFacts { path: "D:/Anime/Show/01.mkv", height: 1080, fps: 23.976, stream: false, hdr: false, on_battery: false };
        assert!(matches(anime, &f));
        let out = apply(&s, anime).unwrap();
        assert_eq!(out.upscaling.preset, "anime");
        assert_eq!(out.framegen.content, "animation");
    }

    #[test]
    fn bad_key_is_reported() {
        let s = Settings::default();
        let mut p = s.profiles[1].clone();
        p.set.insert("video.nope".into(), "1".into());
        assert!(apply(&s, &p).unwrap_err().contains("unknown setting"));
    }
}
