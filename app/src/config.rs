//! Settings (SPEC §15): one human-readable TOML file, validated with line-level errors,
//! hot-reloaded when edited by hand. Portable mode (SPEC §12) keeps everything next to the executable.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Debug, Clone)]
pub struct Paths {
    pub root: PathBuf,
    pub config: PathBuf,
    pub db: PathBuf,
    pub cache: PathBuf,
    pub modules: PathBuf,
    pub shaders: PathBuf,
    pub screenshots: PathBuf,
    pub logs: PathBuf,
    pub updates: PathBuf,
    pub scripts: PathBuf,
    pub portable: bool,
}

impl Paths {
    pub fn detect(force_portable: bool) -> Paths {
        let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)).unwrap_or_else(|| PathBuf::from("."));
        let marker = exe_dir.join("portable");
        #[cfg(target_os = "macos")]
        let marker_alt = exe_dir.join("../../../portable");
        #[cfg(not(target_os = "macos"))]
        let marker_alt = marker.clone();
        let portable = force_portable || marker.exists() || marker_alt.exists();
        let root = if portable {
            if marker_alt.exists() && !marker.exists() {
                exe_dir.join("../../../xen-data")
            } else {
                exe_dir.join("xen-data")
            }
        } else if let Some(d) = directories::ProjectDirs::from("in", "solarquack", "Xen") {
            d.data_dir().to_path_buf()
        } else {
            exe_dir.join("xen-data")
        };
        let p = Paths {
            config: root.join("xen.toml"),
            db: root.join("xen.sqlite"),
            cache: root.join("cache"),
            modules: root.join("modules"),
            shaders: root.join("shaders"),
            screenshots: directories::UserDirs::new()
                .and_then(|u| u.picture_dir().map(|p| p.join("Xen")))
                .filter(|_| !portable)
                .unwrap_or_else(|| root.join("screenshots")),
            logs: root.join("logs"),
            updates: root.join("updates"),
            scripts: root.join("scripts"),
            portable,
            root,
        };
        for d in [&p.root, &p.cache, &p.modules, &p.shaders, &p.logs, &p.updates, &p.scripts] {
            let _ = std::fs::create_dir_all(d);
        }
        p
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Settings {
    pub general: General,
    pub playback: Playback,
    pub video: Video,
    pub upscaling: Upscaling,
    pub framegen: FrameGen,
    pub audio: Audio,
    pub subtitles: Subtitles,
    pub interface: Interface,
    pub streaming: Streaming,
    pub xen: XenSettings,
    pub advanced: Advanced,
    /// Key → command. Overrides the defaults in `keys.rs`.
    pub keys: BTreeMap<String, String>,
    pub profiles: Vec<Profile>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            general: General::default(),
            playback: Playback::default(),
            video: Video::default(),
            upscaling: Upscaling::default(),
            framegen: FrameGen::default(),
            audio: Audio::default(),
            subtitles: Subtitles::default(),
            interface: Interface::default(),
            streaming: Streaming::default(),
            xen: XenSettings::default(),
            advanced: Advanced::default(),
            keys: BTreeMap::new(),
            profiles: crate::profiles::default_profiles(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct General {
    /// Check GitHub Releases for a newer version (at most once a day).
    pub check_updates: bool,
    /// Also offer pre-releases.
    pub beta_channel: bool,
    /// Download updates in the background and install on exit.
    pub auto_install: bool,
    pub skipped_version: String,
    pub last_update_check: u64,
    pub history: bool,
    pub incognito: bool,
    pub excluded_folders: Vec<String>,
    /// replace | append | ask
    pub single_instance: String,
    pub restore_session: bool,
    pub last_seen_version: String,
    pub last_folder: String,
}

impl Default for General {
    fn default() -> Self {
        General {
            check_updates: true,
            beta_channel: false,
            auto_install: true,
            skipped_version: String::new(),
            last_update_check: 0,
            history: true,
            incognito: false,
            excluded_folders: vec![],
            single_instance: "replace".into(),
            restore_session: true,
            last_seen_version: String::new(),
            last_folder: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Playback {
    pub resume: bool,
    pub auto_next: bool,
    pub up_next_seconds: u32,
    /// next | stop | loop | close
    pub end_of_file: String,
    pub watched_percent: f64,
    pub reset_speed_per_file: bool,
    pub seek_small: f64,
    pub seek_medium: f64,
    pub seek_large: f64,
    pub show_skip_intro: bool,
    pub series_detection: bool,
    pub show_gaps: bool,
    pub single_click_pause: bool,
    pub wheel: String,
    pub prevent_sleep: bool,
    pub info_on_open: bool,
}

impl Default for Playback {
    fn default() -> Self {
        Playback {
            resume: true,
            auto_next: true,
            up_next_seconds: 5,
            end_of_file: "next".into(),
            watched_percent: 90.0,
            reset_speed_per_file: true,
            seek_small: 5.0,
            seek_medium: 10.0,
            seek_large: 60.0,
            show_skip_intro: true,
            series_detection: true,
            show_gaps: true,
            single_click_pause: true,
            wheel: "volume".into(),
            prevent_sleep: true,
            info_on_open: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Video {
    /// auto | on | off | copy
    pub hwdec: String,
    /// Codecs that must use software decoding, e.g. ["hevc"].
    pub hwdec_software_codecs: Vec<String>,
    /// auto | bt.2390 | spline | mobius | hable | clip
    pub tone_mapping: String,
    pub hdr_peak_detect: bool,
    pub deband: bool,
    pub dither: bool,
    pub icc_auto: bool,
    pub deinterlace: String,
    pub brightness: i32,
    pub contrast: i32,
    pub saturation: i32,
    pub gamma: i32,
    pub hue: i32,
    pub screenshot_format: String,
    pub screenshot_template: String,
}

impl Default for Video {
    fn default() -> Self {
        Video {
            hwdec: "auto".into(),
            hwdec_software_codecs: vec![],
            tone_mapping: "auto".into(),
            hdr_peak_detect: true,
            deband: false,
            dither: true,
            icc_auto: false,
            deinterlace: "auto".into(),
            brightness: 0,
            contrast: 0,
            saturation: 0,
            gamma: 0,
            hue: 0,
            screenshot_format: "png".into(),
            screenshot_template: "%F-%wH.%wM.%wS".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Upscaling {
    /// Preset id from `enhance::UPSCALE_PRESETS`.
    pub preset: String,
    /// Only upscale when the source is smaller than the window by this factor.
    pub only_below_display: bool,
    pub auto_step_down: bool,
    /// Extra user shaders (paths), applied after the preset, in order.
    pub custom_shaders: Vec<CustomShader>,
    pub sharpen: f32,
}

impl Default for Upscaling {
    fn default() -> Self {
        Upscaling { preset: "balanced".into(), only_below_display: true, auto_step_down: true, custom_shaders: vec![], sharpen: 0.0 }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CustomShader {
    pub path: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct FrameGen {
    pub enabled: bool,
    /// auto | blend | flow | rife | cpu
    pub tier: String,
    /// adaptive | fixed
    pub mode: String,
    pub multiplier: u32,
    /// 0 = match display refresh.
    pub target_fps: f64,
    /// fast | balanced | quality | ultra
    pub quality: String,
    pub flow_scale: u32,
    pub performance_mode: bool,
    /// live | animation | screen
    pub content: String,
    pub blend_kernel: String,
    pub scene_change: f32,
    pub max_source_fps: f64,
    pub min_source_fps: f64,
    pub pause_on_battery: bool,
    pub auto_step_down: bool,
    pub rife_model: String,
    pub warning_seen: bool,
}

impl Default for FrameGen {
    fn default() -> Self {
        FrameGen {
            enabled: false,
            tier: "auto".into(),
            mode: "adaptive".into(),
            multiplier: 2,
            target_fps: 0.0,
            quality: "balanced".into(),
            flow_scale: 75,
            performance_mode: false,
            content: "live".into(),
            blend_kernel: "oversample".into(),
            scene_change: 0.5,
            max_source_fps: 50.0,
            min_source_fps: 10.0,
            pause_on_battery: true,
            auto_step_down: true,
            rife_model: "rife-v4.6".into(),
            warning_seen: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Audio {
    pub volume: f64,
    pub muted: bool,
    pub max_volume: f64,
    pub normalize: bool,
    pub downmix_stereo: bool,
    pub device: String,
    pub exclusive: bool,
    pub passthrough: bool,
    pub preferred_languages: String,
    pub delay_ms: i64,
}

impl Default for Audio {
    fn default() -> Self {
        Audio {
            volume: 100.0,
            muted: false,
            max_volume: 200.0,
            normalize: false,
            downmix_stereo: false,
            device: "auto".into(),
            exclusive: false,
            passthrough: false,
            preferred_languages: "jpn,ja,eng,en".into(),
            delay_ms: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Subtitles {
    pub preferred_languages: String,
    pub auto_load: bool,
    pub visible: bool,
    pub font: String,
    pub size: f64,
    pub color: String,
    pub border_color: String,
    pub border_size: f64,
    pub shadow: f64,
    pub background_box: bool,
    pub margin_y: i64,
    pub bold: bool,
    /// no | scale | force
    pub ass_override: String,
    pub step_ms: i64,
    pub fine_step_ms: i64,
    pub encoding: String,
    pub opensubtitles_api_key: String,
    pub secondary_languages: String,
}

impl Default for Subtitles {
    fn default() -> Self {
        Subtitles {
            preferred_languages: "eng,en".into(),
            auto_load: true,
            visible: true,
            font: "sans-serif".into(),
            size: 46.0,
            color: "#FFFFFF".into(),
            border_color: "#0B1A1D".into(),
            border_size: 2.6,
            shadow: 0.0,
            background_box: false,
            margin_y: 34,
            bold: false,
            ass_override: "scale".into(),
            step_ms: 100,
            fine_step_ms: 10,
            encoding: "auto".into(),
            opensubtitles_api_key: String::new(),
            secondary_languages: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Interface {
    /// nightswim | cutting-room | oled | high-contrast
    pub theme: String,
    /// dark | light | system
    pub scheme: String,
    pub accent: String,
    pub ui_scale: f32,
    pub large_ui: bool,
    pub reduce_transparency: bool,
    pub reduce_motion: bool,
    pub osd_ms: u64,
    pub hide_delay_ms: u64,
    /// 0 off, 1 minimal, 2 standard, 3 detailed
    pub stats_level: u8,
    pub show_ends_at: bool,
    pub show_remaining: bool,
    pub always_on_top: bool,
    pub toasts_muted: Vec<String>,
}

impl Default for Interface {
    fn default() -> Self {
        Interface {
            theme: "nightswim".into(),
            scheme: "dark".into(),
            accent: String::new(),
            ui_scale: 1.0,
            large_ui: false,
            reduce_transparency: false,
            reduce_motion: false,
            osd_ms: 1200,
            hide_delay_ms: 2600,
            stats_level: 0,
            show_ends_at: true,
            show_remaining: false,
            always_on_top: false,
            toasts_muted: vec![],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Streaming {
    pub ytdl: bool,
    pub ytdl_path: String,
    /// 0 = best available.
    pub max_height: u32,
    /// any | av1 | vp9 | h264
    pub prefer_codec: String,
    pub cookies_from_browser: String,
    pub cookies_file: String,
    pub cache_mb: u32,
    pub user_agent: String,
    pub allowed_protocols: String,
}

impl Default for Streaming {
    fn default() -> Self {
        Streaming {
            ytdl: true,
            ytdl_path: String::new(),
            max_height: 0,
            prefer_codec: "any".into(),
            cookies_from_browser: String::new(),
            cookies_file: String::new(),
            cache_mb: 300,
            user_agent: String::new(),
            allowed_protocols: "file,http,https,hls,dash,rtmp,rtsp,smb,ftp,sftp,ytdl,edl".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct XenSettings {
    pub nickname: String,
    pub color: String,
    pub port: u16,
    pub max_guests: u32,
    pub everyone_controls: bool,
    pub require_approval: bool,
    pub wait_for_everyone: bool,
    pub attribution_toasts: bool,
    pub reaction_overlay: bool,
    pub notice_seen: bool,
    pub upnp: bool,
}

impl Default for XenSettings {
    fn default() -> Self {
        XenSettings {
            nickname: String::new(),
            color: "#ED8063".into(),
            port: 47_410,
            max_guests: 8,
            everyone_controls: true,
            require_approval: false,
            wait_for_everyone: true,
            attribution_toasts: true,
            reaction_overlay: true,
            notice_seen: false,
            upnp: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Advanced {
    pub ipc: bool,
    pub log_level: String,
    pub stats_csv: bool,
    /// Raw mpv options appended last, one `key=value` per entry.
    pub mpv_options: Vec<String>,
    pub safe_mode: bool,
}

impl Default for Advanced {
    fn default() -> Self {
        Advanced { ipc: true, log_level: "info".into(), stats_csv: false, mpv_options: vec![], safe_mode: false }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Profile {
    pub name: String,
    pub enabled: bool,
    /// Conditions (all must match). Empty = manual only.
    pub when_path_contains: String,
    pub when_name_matches: String,
    pub when_height_below: u32,
    pub when_fps_below: f64,
    pub when_stream: bool,
    pub when_hdr: bool,
    pub when_on_battery: bool,
    /// Settings applied on top, as `section.key = value` (TOML values).
    pub set: BTreeMap<String, String>,
}

impl Default for Profile {
    fn default() -> Self {
        Profile {
            name: String::new(),
            enabled: true,
            when_path_contains: String::new(),
            when_name_matches: String::new(),
            when_height_below: 0,
            when_fps_below: 0.0,
            when_stream: false,
            when_hdr: false,
            when_on_battery: false,
            set: BTreeMap::new(),
        }
    }
}

pub struct ConfigFile {
    pub path: PathBuf,
    modified: Option<SystemTime>,
}

impl ConfigFile {
    pub fn new(path: PathBuf) -> ConfigFile {
        ConfigFile { path, modified: None }
    }

    /// Load or create. Errors come back with the line number so the UI can show them.
    pub fn load(&mut self) -> Result<Settings, String> {
        if !self.path.exists() {
            let s = Settings::default();
            self.save(&s)?;
            return Ok(s);
        }
        self.modified = std::fs::metadata(&self.path).and_then(|m| m.modified()).ok();
        let text = std::fs::read_to_string(&self.path).map_err(|e| format!("Can't read settings: {e}"))?;
        parse_settings(&text)
    }

    pub fn save(&mut self, s: &Settings) -> Result<(), String> {
        let text = format!(
            "# Xen settings. Edit by hand if you like: Xen reloads this file when you save it.\n# Docs: https://github.com/jeelnadaa/xen/blob/main/docs/CONFIG.md\n\n{}",
            toml::to_string_pretty(s).map_err(|e| e.to_string())?
        );
        let tmp = self.path.with_extension("toml.tmp");
        std::fs::write(&tmp, text).map_err(|e| format!("Can't save settings: {e}"))?;
        std::fs::rename(&tmp, &self.path).map_err(|e| format!("Can't save settings: {e}"))?;
        self.modified = std::fs::metadata(&self.path).and_then(|m| m.modified()).ok();
        Ok(())
    }

    /// Hot reload: returns new settings when the file changed on disk since the last load/save.
    pub fn poll_changed(&mut self) -> Option<Result<Settings, String>> {
        let m = std::fs::metadata(&self.path).and_then(|m| m.modified()).ok();
        if m.is_some() && m != self.modified {
            self.modified = m;
            let text = std::fs::read_to_string(&self.path).ok()?;
            return Some(parse_settings(&text));
        }
        None
    }
}

pub fn parse_settings(text: &str) -> Result<Settings, String> {
    toml::from_str::<Settings>(text).map_err(|e| {
        let line = e.span().map(|s| text[..s.start.min(text.len())].lines().count().max(1));
        match line {
            Some(l) => format!("Line {l}: {}", e.message()),
            None => e.message().to_string(),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_defaults() {
        let s = Settings::default();
        let t = toml::to_string_pretty(&s).unwrap();
        assert_eq!(parse_settings(&t).unwrap(), s);
    }

    #[test]
    fn partial_file_fills_defaults() {
        let s = parse_settings("[framegen]\nenabled = true\ntier = \"blend\"\n").unwrap();
        assert!(s.framegen.enabled);
        assert_eq!(s.framegen.flow_scale, 75);
        assert!(s.general.check_updates);
    }

    #[test]
    fn errors_have_lines() {
        let e = parse_settings("[general]\ncheck_updates = \"yes\"\n").unwrap_err();
        assert!(e.starts_with("Line 2"), "{e}");
    }
}
