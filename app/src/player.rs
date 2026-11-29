//! Playback controller: owns the libmpv instance, renders video into an OpenGL texture that egui draws,
//! observes properties, gathers stats, and applies settings / enhancement plans.

use crate::config::Settings;
use crate::enhance::{FgPlan, UpscalePlan};
use crate::mpv::{self, Event, Mpv, PropValue, RenderContext};
use glow::HasContext;
use serde::Deserialize;
use std::collections::VecDeque;
use std::ffi::c_void;
use std::sync::Arc;

#[derive(Debug, Clone, Default, Deserialize)]
pub struct Track {
    pub id: i64,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub lang: Option<String>,
    #[serde(default)]
    pub codec: Option<String>,
    #[serde(default)]
    pub selected: bool,
    #[serde(default)]
    pub external: bool,
    #[serde(default)]
    pub default: bool,
    #[serde(default)]
    pub forced: bool,
    #[serde(rename = "external-filename", default)]
    pub external_filename: Option<String>,
    #[serde(rename = "demux-w", default)]
    pub w: Option<i64>,
    #[serde(rename = "demux-h", default)]
    pub h: Option<i64>,
    #[serde(rename = "demux-fps", default)]
    pub fps: Option<f64>,
    #[serde(rename = "audio-channels", default)]
    pub channels: Option<i64>,
}

impl Track {
    pub fn label(&self) -> String {
        let mut parts = vec![];
        if let Some(l) = &self.lang {
            parts.push(l.to_uppercase());
        }
        if let Some(t) = &self.title {
            parts.push(t.clone());
        }
        if let Some(c) = &self.codec {
            parts.push(c.clone());
        }
        if self.forced {
            parts.push("forced".into());
        }
        if self.external {
            parts.push("external".into());
        }
        if parts.is_empty() {
            format!("Track {}", self.id)
        } else {
            parts.join(" · ")
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct Chapter {
    pub time: f64,
    #[serde(default)]
    pub title: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct State {
    pub path: String,
    pub title: String,
    pub time: f64,
    pub duration: f64,
    pub paused: bool,
    pub volume: f64,
    pub muted: bool,
    pub speed: f64,
    pub eof: bool,
    pub idle: bool,
    pub buffering: bool,
    pub cache_percent: i64,
    pub chapter: i64,
    pub sub_delay: f64,
    pub audio_delay: f64,
    pub width: i64,
    pub height: i64,
    pub fps: f64,
    pub hwdec: String,
    pub codec: String,
    pub tracks: Vec<Track>,
    pub chapters: Vec<Chapter>,
    pub ab_a: Option<f64>,
    pub ab_b: Option<f64>,
    pub loaded: bool,
    pub audio_only: bool,
    pub cache_seconds: f64,
}

#[derive(Debug, Default)]
pub struct Stats {
    pub source_fps: f64,
    pub output_fps: f64,
    pub display_fps: f64,
    pub drops_decoder: i64,
    pub drops_vo: i64,
    pub delayed: i64,
    pub mistimed: i64,
    pub frame_times: VecDeque<f32>,
    pub rendered: u64,
    pub bitrate: f64,
    pub hdr: String,
    pub out_w: i64,
    pub out_h: i64,
    pub gpu_name: String,
    pub vo_passes: String,
    pub generated_share: f64,
    pub render_calls: u64,
    pub csv: Option<std::fs::File>,
}

impl Stats {
    pub fn total_drops(&self) -> i64 {
        self.drops_decoder + self.drops_vo + self.mistimed
    }
    /// (avg, 1% low as frame time worst-percentile, worst) in ms.
    pub fn frame_time_summary(&self) -> (f32, f32, f32) {
        if self.frame_times.is_empty() {
            return (0.0, 0.0, 0.0);
        }
        let avg = self.frame_times.iter().sum::<f32>() / self.frame_times.len() as f32;
        let mut v: Vec<f32> = self.frame_times.iter().copied().collect();
        v.sort_by(|a, b| a.total_cmp(b));
        let p99 = v[((v.len() as f32 * 0.99) as usize).min(v.len() - 1)];
        (avg, p99, *v.last().unwrap())
    }
}

struct Gl {
    tex: glow::Texture,
    fbo: glow::Framebuffer,
    id: egui::TextureId,
    w: i32,
    h: i32,
}

pub struct Player {
    pub mpv: Option<Mpv>,
    rc: Option<RenderContext>,
    gl: Option<Gl>,
    pub error: Option<String>,
    pub st: State,
    pub stats: Stats,
    ctx_box: *mut egui::Context,
    last_frame_at: Option<std::time::Instant>,
    pub new_frame: bool,
    pub log: VecDeque<String>,
    pub end_reason: Option<(i32, Option<String>)>,
    pub file_loaded_pending: bool,
    pub hwdec_failed_notice: bool,
    pub interpolating: bool,
}

unsafe extern "C" fn wakeup(data: *mut c_void) {
    let ctx = &*(data as *const egui::Context);
    ctx.request_repaint();
}

const OBS: &[(&str, i32)] = &[
    ("time-pos", mpv::FORMAT_DOUBLE),
    ("duration", mpv::FORMAT_DOUBLE),
    ("pause", mpv::FORMAT_FLAG),
    ("volume", mpv::FORMAT_DOUBLE),
    ("mute", mpv::FORMAT_FLAG),
    ("speed", mpv::FORMAT_DOUBLE),
    ("media-title", mpv::FORMAT_STRING),
    ("path", mpv::FORMAT_STRING),
    ("eof-reached", mpv::FORMAT_FLAG),
    ("idle-active", mpv::FORMAT_FLAG),
    ("paused-for-cache", mpv::FORMAT_FLAG),
    ("cache-buffering-state", mpv::FORMAT_INT64),
    ("chapter", mpv::FORMAT_INT64),
    ("sub-delay", mpv::FORMAT_DOUBLE),
    ("audio-delay", mpv::FORMAT_DOUBLE),
    ("video-params/w", mpv::FORMAT_INT64),
    ("video-params/h", mpv::FORMAT_INT64),
    ("container-fps", mpv::FORMAT_DOUBLE),
    ("hwdec-current", mpv::FORMAT_STRING),
    ("video-codec", mpv::FORMAT_STRING),
    ("track-list", mpv::FORMAT_STRING),
    ("chapter-list", mpv::FORMAT_STRING),
    ("ab-loop-a", mpv::FORMAT_STRING),
    ("ab-loop-b", mpv::FORMAT_STRING),
    ("demuxer-cache-duration", mpv::FORMAT_DOUBLE),
];

impl Player {
    pub fn new(ctx: &egui::Context, settings: &Settings, paths: &crate::config::Paths, ytdl_path: Option<String>) -> Player {
        let ctx_box = Box::into_raw(Box::new(ctx.clone()));
        let mut p = Player {
            mpv: None,
            rc: None,
            gl: None,
            error: None,
            st: State { volume: 100.0, speed: 1.0, idle: true, ..Default::default() },
            stats: Stats::default(),
            ctx_box,
            last_frame_at: None,
            new_frame: false,
            log: VecDeque::new(),
            end_reason: None,
            file_loaded_pending: false,
            hwdec_failed_notice: false,
            interpolating: false,
        };
        match Mpv::create() {
            Ok(m) => {
                let opts = base_options(settings, paths, ytdl_path);
                for (k, v) in &opts {
                    if let Err(e) = m.set_option(k, v) {
                        log::warn!("{e}");
                    }
                }
                for raw in &settings.advanced.mpv_options {
                    if let Some((k, v)) = raw.split_once('=') {
                        if let Err(e) = m.set_option(k.trim(), v.trim()) {
                            p.log.push_back(format!("[xen] advanced option ignored: {e}"));
                        }
                    }
                }
                if let Err(e) = m.initialize() {
                    p.error = Some(format!("mpv failed to start: {e}"));
                    return p;
                }
                m.request_log(if settings.advanced.log_level == "debug" { "v" } else { "info" });
                for (i, (name, fmt)) in OBS.iter().enumerate() {
                    m.observe(i as u64 + 1, name, *fmt);
                }
                m.set_wakeup(wakeup, ctx_box as *mut c_void);
                p.mpv = Some(m);
            }
            Err(e) => {
                p.error = Some(format!(
                    "Xen couldn't load libmpv, the playback engine ({e}). Reinstall Xen, or on Linux install libmpv (apt install libmpv2, dnf install mpv-libs, pacman -S mpv)."
                ));
            }
        }
        p
    }

    /// Create the render context once the GL context exists.
    pub fn init_gl(&mut self, get_proc: Option<Arc<dyn Fn(&std::ffi::CStr) -> *const c_void + Send + Sync>>) {
        let (Some(m), Some(gp)) = (&self.mpv, get_proc) else { return };
        match m.create_render_context(gp, wakeup, self.ctx_box as *mut c_void) {
            Ok(rc) => self.rc = Some(rc),
            Err(e) => self.error = Some(format!("Couldn't start the video renderer: {e}. Your graphics driver may be too old; update it or run Xen with --safe-mode.")),
        }
    }

    pub fn ok(&self) -> bool {
        self.mpv.is_some() && self.rc.is_some()
    }

    pub fn cmd(&self, args: &[&str]) -> Result<(), String> {
        self.mpv.as_ref().ok_or("Playback engine isn't loaded.")?.command(args)
    }

    pub fn cmd_str(&self, line: &str) -> Result<(), String> {
        let words = crate::commands::split_words(line);
        let refs: Vec<&str> = words.iter().map(String::as_str).collect();
        self.cmd(&refs)
    }

    pub fn set(&self, name: &str, value: &str) -> Result<(), String> {
        self.mpv.as_ref().ok_or("Playback engine isn't loaded.")?.set_str(name, value)
    }

    pub fn set_f64(&self, name: &str, value: f64) {
        if let Some(m) = &self.mpv {
            let _ = m.set_f64(name, value);
        }
    }

    pub fn set_flag(&self, name: &str, value: bool) {
        if let Some(m) = &self.mpv {
            let _ = m.set_flag(name, value);
        }
    }

    pub fn get_str(&self, name: &str) -> Option<String> {
        self.mpv.as_ref()?.get_str(name)
    }

    pub fn get_f64(&self, name: &str) -> Option<f64> {
        self.mpv.as_ref()?.get_f64(name)
    }

    pub fn load(&mut self, target: &str, start: Option<f64>) {
        self.st.loaded = false;
        self.end_reason = None;
        let opts = start.filter(|s| *s > 0.0).map(|s| format!("start={s:.3}")).unwrap_or_default();
        let r = if opts.is_empty() { self.cmd(&["loadfile", target, "replace"]) } else { self.cmd(&["loadfile", target, "replace", "-1", &opts]) }
            .or_else(|_| self.cmd(&["loadfile", target, "replace", &opts]));
        if let Err(e) = r {
            self.error = Some(e);
        }
    }

    /// Drain mpv events. Returns events the app cares about.
    pub fn poll(&mut self) -> Vec<Event> {
        let mut out = vec![];
        let Some(m) = &self.mpv else { return out };
        let mut raw = vec![];
        while let Some(ev) = m.poll_event() {
            raw.push(ev);
        }
        for ev in raw {
            match &ev {
                Event::Property { name, value } => self.on_prop(name, value),
                Event::Log { level, prefix, text } => {
                    if text.contains("Using software decoding") || (prefix == "vd" && text.contains("hardware decoding failed")) || text.contains("Could not create device") {
                        self.hwdec_failed_notice = true;
                    }
                    self.log.push_back(format!("[{prefix}] {level}: {text}"));
                    while self.log.len() > 2000 {
                        self.log.pop_front();
                    }
                }
                Event::FileLoaded => {
                    self.st.loaded = true;
                    self.file_loaded_pending = true;
                    self.stats.drops_decoder = 0;
                    self.stats.drops_vo = 0;
                }
                Event::EndFile { reason, error } => self.end_reason = Some((*reason, error.clone())),
                _ => {}
            }
            out.push(ev);
        }
        out
    }

    fn on_prop(&mut self, name: &str, v: &PropValue) {
        let st = &mut self.st;
        match name {
            "time-pos" => st.time = v.as_f64().unwrap_or(0.0),
            "duration" => st.duration = v.as_f64().unwrap_or(0.0),
            "pause" => st.paused = v.as_bool().unwrap_or(false),
            "volume" => st.volume = v.as_f64().unwrap_or(100.0),
            "mute" => st.muted = v.as_bool().unwrap_or(false),
            "speed" => st.speed = v.as_f64().unwrap_or(1.0),
            "media-title" => st.title = v.as_str().unwrap_or("").to_string(),
            "path" => st.path = v.as_str().unwrap_or("").to_string(),
            "eof-reached" => st.eof = v.as_bool().unwrap_or(false),
            "idle-active" => st.idle = v.as_bool().unwrap_or(true),
            "paused-for-cache" => st.buffering = v.as_bool().unwrap_or(false),
            "cache-buffering-state" => st.cache_percent = v.as_f64().unwrap_or(100.0) as i64,
            "chapter" => st.chapter = v.as_f64().unwrap_or(-1.0) as i64,
            "sub-delay" => st.sub_delay = v.as_f64().unwrap_or(0.0),
            "audio-delay" => st.audio_delay = v.as_f64().unwrap_or(0.0),
            "video-params/w" => st.width = v.as_f64().unwrap_or(0.0) as i64,
            "video-params/h" => st.height = v.as_f64().unwrap_or(0.0) as i64,
            "container-fps" => st.fps = v.as_f64().unwrap_or(0.0),
            "hwdec-current" => st.hwdec = v.as_str().unwrap_or("no").to_string(),
            "video-codec" => st.codec = v.as_str().unwrap_or("").to_string(),
            "track-list" => {
                st.tracks = v.as_str().and_then(|s| serde_json::from_str(s).ok()).unwrap_or_default();
                st.audio_only = st.loaded && !st.tracks.iter().any(|t| t.kind == "video" && !t.codec.as_deref().map(|c| c.contains("png") || c.contains("mjpeg")).unwrap_or(false));
            }
            "chapter-list" => st.chapters = v.as_str().and_then(|s| serde_json::from_str(s).ok()).unwrap_or_default(),
            "ab-loop-a" => st.ab_a = v.as_str().and_then(|s| s.parse().ok()),
            "ab-loop-b" => st.ab_b = v.as_str().and_then(|s| s.parse().ok()),
            "demuxer-cache-duration" => st.cache_seconds = v.as_f64().unwrap_or(0.0),
            _ => {}
        }
    }

    /// Once a second: counters for the overlay and step-down.
    pub fn sample_stats(&mut self) {
        let Some(m) = &self.mpv else { return };
        let s = &mut self.stats;
        // The container rate is the real source; with a filter active, estimated-vf-fps is the filter output.
        s.source_fps = m.get_f64("container-fps").filter(|f| *f > 0.0).or_else(|| m.get_f64("estimated-vf-fps")).unwrap_or(0.0);
        s.drops_decoder = m.get_i64("decoder-frame-drop-count").unwrap_or(0);
        s.drops_vo = m.get_i64("frame-drop-count").unwrap_or(0);
        s.delayed = m.get_i64("vo-delayed-frame-count").unwrap_or(0);
        s.mistimed = m.get_i64("mistimed-frame-count").unwrap_or(0);
        s.bitrate = m.get_f64("video-bitrate").unwrap_or(0.0);
        s.out_w = m.get_i64("video-out-params/dw").unwrap_or(0);
        s.out_h = m.get_i64("video-out-params/dh").unwrap_or(0);
        let gamma = m.get_str("video-params/gamma").unwrap_or_default();
        s.hdr = match gamma.as_str() {
            "pq" => "HDR10 (PQ)".into(),
            "hlg" => "HLG".into(),
            "" => String::new(),
            _ => "SDR".into(),
        };
        if s.output_fps > 0.0 && s.source_fps > 0.0 {
            s.generated_share = (1.0 - s.source_fps / s.output_fps).clamp(0.0, 1.0);
        }
        if let Some(f) = &mut s.csv {
            use std::io::Write;
            let (avg, p99, worst) = {
                let ft: Vec<f32> = s.frame_times.iter().copied().collect();
                let avg = if ft.is_empty() { 0.0 } else { ft.iter().sum::<f32>() / ft.len() as f32 };
                (avg, ft.iter().copied().fold(0.0, f32::max), ft.last().copied().unwrap_or(0.0))
            };
            let _ = writeln!(f, "{},{:.3},{:.3},{},{},{},{:.2},{:.2},{:.2}", crate::db::now(), s.source_fps, s.output_fps, s.drops_decoder, s.drops_vo, s.mistimed, avg, p99, worst);
        }
    }

    /// Render the current frame into our texture. Call every UI frame while video is visible.
    pub fn render(&mut self, gl: &glow::Context, frame: &mut eframe::Frame, w: i32, h: i32, force: bool) -> Option<egui::TextureId> {
        self.stats.render_calls += 1;
        let rc = self.rc.as_ref()?;
        let (w, h) = (w.max(16), h.max(16));
        let mut resized = false;
        unsafe {
            if self.gl.is_none() {
                let tex = gl.create_texture().ok()?;
                let fbo = gl.create_framebuffer().ok()?;
                gl.bind_texture(glow::TEXTURE_2D, Some(tex));
                gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_MIN_FILTER, glow::LINEAR as i32);
                gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_MAG_FILTER, glow::LINEAR as i32);
                gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_WRAP_S, glow::CLAMP_TO_EDGE as i32);
                gl.tex_parameter_i32(glow::TEXTURE_2D, glow::TEXTURE_WRAP_T, glow::CLAMP_TO_EDGE as i32);
                let id = frame.register_native_glow_texture(tex);
                self.gl = Some(Gl { tex, fbo, id, w: 0, h: 0 });
                self.stats.gpu_name = gl.get_parameter_string(glow::RENDERER);
            }
            let g = self.gl.as_mut().unwrap();
            if g.w != w || g.h != h {
                gl.bind_texture(glow::TEXTURE_2D, Some(g.tex));
                gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, w, h, 0, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None));
                gl.bind_framebuffer(glow::FRAMEBUFFER, Some(g.fbo));
                gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(g.tex), 0);
                gl.bind_framebuffer(glow::FRAMEBUFFER, None);
                g.w = w;
                g.h = h;
                resized = true;
            }
        }
        let wants = rc.update();
        if wants || resized || force || self.interpolating {
            let g = self.gl.as_ref().unwrap();
            let fbo_id = g.fbo.0.get() as i32;
            rc.render(fbo_id, w, h, false);
            unsafe {
                gl.bind_framebuffer(glow::FRAMEBUFFER, None);
            }
            let now = std::time::Instant::now();
            if wants {
                if let Some(prev) = self.last_frame_at {
                    let dt = now.duration_since(prev).as_secs_f32() * 1000.0;
                    if dt < 500.0 {
                        self.stats.frame_times.push_back(dt);
                        while self.stats.frame_times.len() > 240 {
                            self.stats.frame_times.pop_front();
                        }
                        let avg = self.stats.frame_times.iter().rev().take(60).sum::<f32>() / self.stats.frame_times.len().min(60) as f32;
                        if avg > 0.0 {
                            self.stats.output_fps = 1000.0 / avg as f64;
                        }
                    }
                }
                self.last_frame_at = Some(now);
                self.stats.rendered += 1;
            }
            self.new_frame = true;
        }
        Some(self.gl.as_ref().unwrap().id)
    }

    pub fn report_swap(&self) {
        if let Some(rc) = &self.rc {
            rc.report_swap();
        }
    }

    /// Apply a frame-generation plan.
    pub fn apply_framegen(&mut self, p: &FgPlan, script_path: &std::path::Path, hwdec_setting: &str) -> Result<(), String> {
        if let Some(s) = &p.script {
            std::fs::write(script_path, s).map_err(|e| format!("Can't write frame generation script: {e}"))?;
        }
        self.interpolating = p.interpolation;
        self.set_flag("interpolation", p.interpolation);
        let _ = self.set("tscale", &p.tscale);
        let _ = self.set("video-sync", &p.video_sync);
        if p.needs_copy {
            // Filters need frames in system memory: keep hardware decoding, but copy back.
            let _ = self.set("hwdec", if hwdec_setting == "off" { "no" } else { "auto-copy-safe" });
        } else {
            let _ = self.set("hwdec", &hwdec_value(hwdec_setting));
        }
        // Replace only our own filter (labelled @xenfg) so user filters survive.
        let _ = self.cmd(&["vf", "remove", "@xenfg"]);
        if !p.vf.is_empty() {
            self.cmd(&["vf", "add", &format!("@xenfg:{}", p.vf)]).map_err(|e| format!("Frame generation filter failed: {e}"))?;
        }
        Ok(())
    }

    pub fn apply_upscale(&self, p: &UpscalePlan) {
        let _ = self.set("scale", &p.scale);
        let _ = self.set("cscale", &p.cscale);
        let _ = self.set("dscale", &p.dscale);
        self.set_flag("correct-downscaling", p.correct_downscaling);
        self.set_flag("sigmoid-upscaling", p.sigmoid);
        let _ = self.cmd(&["change-list", "glsl-shaders", "clr", ""]);
        for s in &p.shaders {
            let _ = self.cmd(&["change-list", "glsl-shaders", "append", &s.to_string_lossy()]);
        }
    }

    /// Settings that can change at runtime.
    pub fn apply_settings(&self, s: &Settings) {
        let v = &s.video;
        let _ = self.set("tone-mapping", &v.tone_mapping);
        self.set_flag("hdr-compute-peak", v.hdr_peak_detect);
        self.set_flag("deband", v.deband);
        let _ = self.set("dither-depth", if v.dither { "auto" } else { "no" });
        self.set_flag("icc-profile-auto", v.icc_auto);
        for (k, val) in [("brightness", v.brightness), ("contrast", v.contrast), ("saturation", v.saturation), ("gamma", v.gamma), ("hue", v.hue)] {
            self.set_f64(k, val as f64);
        }
        let _ = self.set("screenshot-format", &v.screenshot_format);
        let _ = self.set("screenshot-template", &v.screenshot_template);
        let a = &s.audio;
        self.set_f64("volume-max", a.max_volume);
        let _ = self.set("alang", &a.preferred_languages);
        let _ = self.set("audio-device", &a.device);
        self.set_flag("audio-exclusive", a.exclusive);
        let _ = self.set("audio-spdif", if a.passthrough { "ac3,eac3,dts,dts-hd,truehd" } else { "" });
        let _ = self.set("audio-channels", if a.downmix_stereo { "stereo" } else { "auto-safe" });
        let _ = self.set("af", if a.normalize { "lavfi=[loudnorm=I=-20]" } else { "" });
        let t = &s.subtitles;
        let _ = self.set("slang", &t.preferred_languages);
        let _ = self.set("sub-font", &t.font);
        self.set_f64("sub-font-size", t.size);
        let _ = self.set("sub-color", &t.color);
        let _ = self.set("sub-border-color", &t.border_color);
        self.set_f64("sub-border-size", t.border_size);
        self.set_f64("sub-shadow-offset", t.shadow);
        let _ = self.set("sub-border-style", if t.background_box { "background-box" } else { "outline-and-shadow" });
        let _ = self.set("sub-back-color", "#B30B1A1D");
        self.set_f64("sub-margin-y", t.margin_y as f64);
        self.set_flag("sub-bold", t.bold);
        let _ = self.set("sub-ass-override", &t.ass_override);
        let _ = self.set("sub-codepage", if t.encoding == "auto" { "auto" } else { &t.encoding });
        self.set_flag("sub-visibility", t.visible);
        let st = &s.streaming;
        let ytdl_format = ytdl_format(st.max_height, &st.prefer_codec);
        let _ = self.set("ytdl-format", &ytdl_format);
        let mut raw = vec![];
        if !st.cookies_from_browser.is_empty() {
            raw.push(format!("cookies-from-browser={}", st.cookies_from_browser));
        }
        if !st.cookies_file.is_empty() {
            raw.push(format!("cookies={}", st.cookies_file));
        }
        let _ = self.set("ytdl-raw-options", &raw.join(","));
        let _ = self.set("demuxer-max-bytes", &format!("{}MiB", st.cache_mb));
        if !st.user_agent.is_empty() {
            let _ = self.set("user-agent", &st.user_agent);
        }
        let _ = self.set("protocol-whitelist", &st.allowed_protocols);
    }

    pub fn screenshot(&self, with_subs: bool) -> Result<(), String> {
        self.cmd(&["screenshot", if with_subs { "subtitles" } else { "video" }])
    }

    pub fn destroy_gl(&mut self, gl: Option<&glow::Context>) {
        self.rc = None;
        if let (Some(g), Some(gl)) = (self.gl.take(), gl) {
            unsafe {
                gl.delete_framebuffer(g.fbo);
            }
        }
    }
}

impl Drop for Player {
    fn drop(&mut self) {
        self.rc = None;
        self.mpv = None;
        unsafe { drop(Box::from_raw(self.ctx_box)) };
    }
}

pub fn hwdec_value(setting: &str) -> String {
    match setting {
        "off" => "no".into(),
        "on" => "auto".into(),
        "copy" => "auto-copy-safe".into(),
        _ => {
            if cfg!(all(unix, not(target_os = "macos"))) {
                // The render API doesn't get a display handle here, so VAAPI interop is unavailable:
                // copy-back keeps hardware decoding working everywhere.
                "auto-copy-safe".into()
            } else {
                "auto-safe".into()
            }
        }
    }
}

pub fn ytdl_format(max_h: u32, codec: &str) -> String {
    let h = if max_h > 0 { format!("[height<=?{max_h}]") } else { String::new() };
    let c = match codec {
        "av1" => "[vcodec^=av01]",
        "vp9" => "[vcodec^=vp9]",
        "h264" => "[vcodec^=avc1]",
        _ => "",
    };
    if c.is_empty() {
        format!("bestvideo{h}+bestaudio/best{h}")
    } else {
        format!("bestvideo{h}{c}+bestaudio/bestvideo{h}+bestaudio/best{h}")
    }
}

fn base_options(s: &Settings, paths: &crate::config::Paths, ytdl_path: Option<String>) -> Vec<(String, String)> {
    let mut v: Vec<(&str, String)> = vec![
        ("vo", "libmpv".into()),
        ("config", "no".into()),
        ("terminal", "no".into()),
        ("idle", "yes".into()),
        ("keep-open", "yes".into()),
        ("input-default-bindings", "no".into()),
        ("input-vo-keyboard", "no".into()),
        ("osc", "no".into()),
        ("osd-level", "1".into()),
        ("osd-bar", "no".into()),
        ("load-stats-overlay", "no".into()),
        ("load-console", "no".into()),
        ("load-select", "no".into()),
        ("load-commands", "no".into()),
        ("load-positioning", "no".into()),
        ("load-auto-profiles", "no".into()),
        ("hwdec", hwdec_value(&s.video.hwdec)),
        ("hwdec-codecs", "all".into()),
        ("hr-seek", "yes".into()),
        ("video-timing-offset", "0".into()),
        ("sub-auto", if s.subtitles.auto_load { "fuzzy".into() } else { "no".into() }),
        ("sub-file-paths", "Subs:Subtitles:subs".into()),
        ("audio-file-auto", "fuzzy".into()),
        ("volume", format!("{}", s.audio.volume)),
        ("mute", if s.audio.muted { "yes".into() } else { "no".into() }),
        ("volume-max", format!("{}", s.audio.max_volume)),
        ("cache", "auto".into()),
        ("demuxer-readahead-secs", "20".into()),
        ("screenshot-directory", paths.screenshots.display().to_string()),
        ("ytdl", if s.streaming.ytdl { "yes".into() } else { "no".into() }),
        ("reset-on-next-file", if s.playback.reset_speed_per_file { "speed,video-aspect-override,video-zoom,video-rotate".into() } else { "video-aspect-override".into() }),
        ("gpu-shader-cache-dir", paths.cache.join("shaders").display().to_string()),
        ("icc-cache-dir", paths.cache.join("icc").display().to_string()),
        ("watch-later-dir", paths.cache.join("watch_later").display().to_string()),
        ("stop-screensaver", if s.playback.prevent_sleep { "yes".into() } else { "no".into() }),
        ("deinterlace", s.video.deinterlace.clone()),
        ("audio-display", "embedded-first".into()),
        ("image-display-duration", "inf".into()),
    ];
    if !s.video.hwdec_software_codecs.is_empty() {
        let all = ["h264", "hevc", "vp8", "vp9", "av1", "mpeg2video", "mpeg4", "vc1", "wmv3", "mjpeg", "prores"];
        let allowed: Vec<&str> = all.iter().copied().filter(|c| !s.video.hwdec_software_codecs.iter().any(|x| x == c)).collect();
        v.push(("hwdec-codecs", allowed.join(",")));
    }
    if let Some(p) = ytdl_path.filter(|p| !p.is_empty()) {
        v.push(("script-opts", format!("ytdl_hook-ytdl_path={p}")));
    }
    if s.advanced.safe_mode {
        v.push(("hwdec", "no".into()));
        v.push(("glsl-shaders", String::new()));
    }
    v.into_iter().map(|(k, val)| (k.to_string(), val)).collect()
}
