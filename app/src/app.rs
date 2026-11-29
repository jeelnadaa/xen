//! Application state and behaviour. Drawing lives in `ui/`.

use crate::commands;
use crate::config::{ConfigFile, Paths, Settings};
use crate::db::{Db, HistoryEntry, SeriesPrefs};
use crate::enhance::{self, Caps, FgInputs, FgPlan, GpuTier, StepAction, StepDown, Tier, UpscalePlan};
use crate::modules::{self, Manager};
use crate::mpv::Event as MpvEvent;
use crate::player::Player;
use crate::series;
use crate::tools;
use crate::updater;
use crate::util::fmt_time;
use crate::xen::{self, Action, Party};
use crossbeam_channel::{unbounded, Receiver, Sender};
use std::path::{Path, PathBuf};
use std::sync::Arc;

#[derive(Debug, Clone, Default)]
pub struct PlItem {
    pub path: String,
    pub title: String,
    pub label: String,
    pub gap: Option<String>,
    pub missing: bool,
    pub progress: f32,
    pub watched: bool,
}

impl PlItem {
    pub fn is_url(&self) -> bool {
        self.path.contains("://")
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ToastKind {
    Info,
    Warn,
    Bad,
    Person,
}

#[derive(Debug, Clone)]
pub struct Toast {
    pub id: String,
    pub text: String,
    pub kind: ToastKind,
    pub until: f64,
    pub action: Option<(String, String)>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dock {
    Playlist,
    Party,
    Subtitles,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Dialog {
    None,
    OpenUrl,
    GotoTime,
    StartParty,
    JoinParty,
    Sync,
    SubTools,
    Offline,
    Update,
    WhatsNew,
    History,
    Logs,
    About,
    Restore(Vec<String>, usize, f64),
    FgWarning,
}

#[derive(Default)]
pub struct PartyUi {
    pub code: String,
    pub link: String,
    pub fingerprint: String,
    pub reach: String,
    pub party_name: String,
    pub members: Vec<xen::Member>,
    pub chat: Vec<xen::ChatLine>,
    pub input: String,
    pub reactions: Vec<(String, String, f64, f32)>,
    pub waiting: Vec<String>,
    pub base_speed: f64,
    pub form_name: String,
    pub form_password: String,
    pub form_code: String,
    pub unread: usize,
    pub last_report: f64,
    pub last_state_version: u64,
    pub party_id: String,
}

#[derive(Default)]
pub struct SyncUi {
    pub sub_path: Option<PathBuf>,
    pub file: Option<crate::subs::SubFile>,
    pub original: Option<crate::subs::SubFile>,
    pub selected: Option<usize>,
    pub mark_a: Option<(f64, f64)>,
    pub mark_b: Option<(f64, f64)>,
    pub preview: bool,
    pub applied: Option<crate::subs::Transform>,
    pub undo: Vec<crate::subs::Transform>,
    pub redo: Vec<crate::subs::Transform>,
    pub error: String,
    pub filter: String,
    pub fps_from: f64,
    pub fps_to: f64,
}

pub struct UpdateUi {
    pub checking: bool,
    pub found: Option<updater::Update>,
    pub error: Option<String>,
    pub progress: Arc<crate::net::Progress>,
    pub downloading: bool,
    pub ready: Option<PathBuf>,
    pub manual: bool,
}

pub enum Bg {
    UpdateChecked(Result<Option<updater::Update>, String>, bool),
    UpdateDownloaded(Result<PathBuf, String>),
    Hashed(String, String),
}

pub struct UiState {
    pub dock: Option<Dock>,
    pub palette_open: bool,
    pub palette_query: String,
    pub palette_sel: usize,
    pub settings_open: bool,
    pub settings_group: usize,
    pub settings_search: String,
    pub dialog: Dialog,
    pub last_activity: f64,
    pub hide_all: bool,
    pub compare_hold: bool,
    pub fullscreen: bool,
    pub pip: bool,
    pub ontop: bool,
    pub raw_config: String,
    pub raw_error: String,
    pub url_input: String,
    pub goto_input: String,
    pub goto_error: String,
    pub history_search: String,
    pub info_until: f64,
    pub key_capture: Option<String>,
    pub seek_hover: Option<f64>,
    pub new_key: String,
    pub new_cmd: String,
    pub tools_sub: Option<PathBuf>,
    pub tools_encoder: usize,
    pub tools_crf: u32,
    pub tools_fps: f64,
    pub tools_factor: u32,
    pub tools_translate: bool,
    pub drag_from: Option<usize>,
    pub mute_toasts_hint: bool,
    pub split_view: bool,
}

pub struct App {
    pub ctx: egui::Context,
    pub paths: Paths,
    pub cfg_file: ConfigFile,
    /// What the user saved.
    pub base: Settings,
    /// What is in effect (base + matching profile).
    pub s: Settings,
    pub profile: Option<String>,
    pub config_error: Option<String>,
    pub db: Option<Db>,
    pub player: Player,
    pub playlist: Vec<PlItem>,
    pub current: Option<usize>,
    pub series_key: String,
    pub series_title: String,
    pub file_id: Option<String>,
    pub keymap: Vec<(String, String)>,
    pub caps: Caps,
    pub modules: Manager,
    pub ui: UiState,
    pub toasts: Vec<Toast>,
    pub osd: Option<(String, f64)>,
    pub fg: Option<FgPlan>,
    pub fg_live: Option<(String, String)>,
    pub up: UpscalePlan,
    pub stepdown: StepDown,
    pub display_fps: f64,
    dt_samples: Vec<f32>,
    pub party: Option<Party>,
    pub pui: PartyUi,
    pub sync: SyncUi,
    pub upd: UpdateUi,
    pub jobs: Vec<tools::Job>,
    pub ipc: Option<Receiver<crate::ipc::Request>>,
    pub bg_tx: Sender<Bg>,
    bg_rx: Receiver<Bg>,
    pub up_next: Option<f64>,
    pub sleep_after_this: bool,
    pub resume_offer: Option<(f64, f64)>,
    pub skip_target: Option<(String, f64)>,
    last_tick: f64,
    last_save: f64,
    pub time: f64,
    pending_start: Option<f64>,
    pub gl_ready: bool,
    pub prefs: SeriesPrefs,
    pub install_kind: updater::InstallKind,
    pub cli_open: Vec<String>,
    pub cli_start: Option<f64>,
    pub fg_status_path: PathBuf,
    pub fg_script_path: PathBuf,
    pub quit_requested: bool,
    pub forced_profile: Option<String>,
    pub restart_after_update: bool,
    last_source: (i64, i64, i64),
    applied_up: Option<UpscalePlan>,
    applied_fg: Option<FgPlan>,
}

pub struct Launch {
    pub open: Vec<String>,
    pub start: Option<f64>,
    pub profile: Option<String>,
    pub fullscreen: bool,
    pub portable: bool,
    pub safe_mode: bool,
    pub xen_join: Option<String>,
    pub xen_host: bool,
    pub overrides: Vec<(String, String)>,
}

impl App {
    pub fn new(cc: &eframe::CreationContext, launch: Launch) -> App {
        let ctx = cc.egui_ctx.clone();
        egui_extras_install(&ctx);
        ctx.set_fonts(crate::ui::theme::fonts());
        let paths = Paths::detect(launch.portable);
        crate::logging::init(&paths.logs);
        let mut cfg_file = ConfigFile::new(paths.config.clone());
        let (mut base, config_error) = match cfg_file.load() {
            Ok(s) => (s, None),
            Err(e) => (Settings::default(), Some(e)),
        };
        if launch.safe_mode {
            base.advanced.safe_mode = true;
            base.framegen.enabled = false;
            base.upscaling.preset = "off".into();
        }
        let db = match Db::open(&paths.db) {
            Ok(d) => Some(d),
            Err(e) => {
                log::error!("{e}");
                None
            }
        };
        let modules = Manager::new(paths.modules.clone(), paths.shaders.clone());
        let ytdl = if base.streaming.ytdl_path.is_empty() {
            modules.tool("yt-dlp", "yt-dlp").map(|p| p.display().to_string())
        } else {
            Some(base.streaming.ytdl_path.clone())
        };
        let mut player = Player::new(&ctx, &base, &paths, ytdl);
        player.init_gl(cc.get_proc_address.clone());
        if let Some(gl) = &cc.gl {
            use glow::HasContext;
            player.stats.gpu_name = unsafe { gl.get_parameter_string(glow::RENDERER) };
        }
        let vendor = cc.gl.as_ref().map(|gl| unsafe { glow::HasContext::get_parameter_string(gl.as_ref(), glow::VENDOR) }).unwrap_or_default();
        let gpu = GpuTier::from_renderer(&player.stats.gpu_name, &vendor);
        let caps = Caps { gpu, gpu_name: player.stats.gpu_name.clone(), vapoursynth: modules::vapoursynth_available(), shader_dir: paths.shaders.clone() };
        let keymap = commands::keymap(&base.keys);
        let (bg_tx, bg_rx) = unbounded();
        let raw = std::fs::read_to_string(&paths.config).unwrap_or_default();
        let ipc = if base.advanced.ipc {
            let c = ctx.clone();
            crate::ipc::serve(move || c.request_repaint()).map_err(|e| log::warn!("{e}")).ok()
        } else {
            None
        };
        let fg_status_path = paths.cache.join("framegen-status.json");
        let fg_script_path = paths.cache.join("framegen.vpy");
        let s = base.clone();
        let mut app = App {
            ctx: ctx.clone(),
            paths,
            cfg_file,
            s,
            base,
            profile: None,
            config_error,
            db,
            player,
            playlist: vec![],
            current: None,
            series_key: String::new(),
            series_title: String::new(),
            file_id: None,
            keymap,
            caps,
            modules,
            ui: UiState {
                dock: None,
                palette_open: false,
                palette_query: String::new(),
                palette_sel: 0,
                settings_open: false,
                settings_group: 0,
                settings_search: String::new(),
                dialog: Dialog::None,
                last_activity: 0.0,
                hide_all: false,
                compare_hold: false,
                fullscreen: launch.fullscreen,
                pip: false,
                ontop: false,
                raw_config: raw,
                raw_error: String::new(),
                url_input: String::new(),
                goto_input: String::new(),
                goto_error: String::new(),
                history_search: String::new(),
                info_until: 0.0,
                key_capture: None,
                seek_hover: None,
                new_key: String::new(),
                new_cmd: String::new(),
                tools_sub: None,
                tools_encoder: 0,
                tools_crf: 20,
                tools_fps: 60.0,
                tools_factor: 2,
                tools_translate: false,
                drag_from: None,
                mute_toasts_hint: false,
                split_view: false,
            },
            toasts: vec![],
            osd: None,
            fg: None,
            fg_live: None,
            up: UpscalePlan::default(),
            stepdown: StepDown::default(),
            display_fps: 0.0,
            dt_samples: vec![],
            party: None,
            pui: PartyUi { base_speed: 1.0, ..Default::default() },
            sync: SyncUi { fps_from: 25.0, fps_to: 23.976, ..Default::default() },
            upd: UpdateUi { checking: false, found: None, error: None, progress: Arc::new(Default::default()), downloading: false, ready: None, manual: false },
            jobs: vec![],
            ipc,
            bg_tx,
            bg_rx,
            up_next: None,
            sleep_after_this: false,
            resume_offer: None,
            skip_target: None,
            last_tick: 0.0,
            last_save: 0.0,
            time: 0.0,
            pending_start: None,
            gl_ready: cc.gl.is_some(),
            prefs: SeriesPrefs::default(),
            install_kind: updater::InstallKind::detect(),
            cli_open: launch.open.clone(),
            cli_start: launch.start,
            fg_status_path,
            fg_script_path,
            quit_requested: false,
            forced_profile: None,
            restart_after_update: false,
            last_source: (0, 0, 0),
            applied_up: None,
            applied_fg: None,
        };
        for (k, v) in &launch.overrides {
            if let Err(e) = app.player.set(k, v) {
                app.toast(ToastKind::Warn, &format!("--{k}: {e}"));
            }
        }
        if let Some(p) = launch.profile {
            app.apply_profile_named(&p);
        }
        app.apply_theme();
        app.player.apply_settings(&app.s);
        app.refresh_plans(true);
        if let Some(e) = app.config_error.clone() {
            app.toast(ToastKind::Bad, &format!("Settings file has an error, defaults are in use. {e}"));
        }
        if let Some(e) = app.player.error.clone() {
            app.toast(ToastKind::Bad, &e);
        }
        if app.upd_pending_whats_new() {
            app.ui.dialog = Dialog::WhatsNew;
        }
        if !app.cli_open.is_empty() {
            let open = std::mem::take(&mut app.cli_open);
            app.open_paths(open.iter().map(PathBuf::from).collect(), true);
            if let Some(t) = app.cli_start {
                app.pending_start = Some(t);
            }
        } else if app.base.general.restore_session {
            if let Some(db) = &app.db {
                if let (Some(list), Some(idx)) = (db.load_playlist("_session"), db.kv_get("session_index").and_then(|s| s.parse::<usize>().ok())) {
                    let crashed = db.kv_get("clean_exit").as_deref() == Some("0");
                    if crashed && !list.is_empty() {
                        let pos = db.kv_get("session_pos").and_then(|s| s.parse().ok()).unwrap_or(0.0);
                        app.ui.dialog = Dialog::Restore(list, idx, pos);
                    }
                }
            }
        }
        if let Some(db) = &app.db {
            db.kv_set("clean_exit", "0");
        }
        if let Some(code) = launch.xen_join {
            app.pui.form_code = code;
            app.ui.dialog = Dialog::JoinParty;
        } else if launch.xen_host {
            app.ui.dialog = Dialog::StartParty;
        }
        if app.ui.fullscreen {
            ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(true));
        }
        app.maybe_check_updates(false);
        app
    }

    // ------------------------------------------------------------------ helpers

    pub fn toast(&mut self, kind: ToastKind, text: &str) {
        self.toast_id(kind, text, text, None);
    }

    pub fn toast_id(&mut self, kind: ToastKind, id: &str, text: &str, action: Option<(&str, &str)>) {
        if self.base.interface.toasts_muted.iter().any(|m| id.starts_with(m.as_str())) {
            return;
        }
        self.toasts.retain(|t| t.id != id);
        let secs = match kind {
            ToastKind::Bad => 9.0,
            ToastKind::Warn => 6.0,
            _ => 4.0,
        };
        self.toasts.push(Toast {
            id: id.into(),
            text: text.into(),
            kind,
            until: self.time + secs,
            action: action.map(|(l, c)| (l.to_string(), c.to_string())),
        });
        while self.toasts.len() > 4 {
            self.toasts.remove(0);
        }
        self.ctx.request_repaint();
    }

    pub fn show_osd(&mut self, text: impl Into<String>) {
        self.osd = Some((text.into(), self.time + self.s.interface.osd_ms as f64 / 1000.0));
    }

    pub fn palette(&self) -> crate::ui::theme::Palette {
        crate::ui::theme::palette(&self.s.interface.theme, &self.s.interface.scheme, &self.s.interface.accent)
    }

    pub fn apply_theme(&self) {
        let p = self.palette();
        let scale = self.s.interface.ui_scale * if self.s.interface.large_ui { 1.18 } else { 1.0 };
        crate::ui::theme::apply(&self.ctx, &p, scale, self.s.interface.reduce_motion);
    }

    pub fn save_settings(&mut self) {
        self.keymap = commands::keymap(&self.base.keys);
        if let Err(e) = self.cfg_file.save(&self.base) {
            self.toast(ToastKind::Bad, &e);
        }
        self.ui.raw_config = std::fs::read_to_string(&self.paths.config).unwrap_or_default();
        self.recompute_effective();
    }

    /// Re-derive effective settings from base + profile and push them to mpv.
    pub fn recompute_effective(&mut self) {
        let facts_path = self.current_path().unwrap_or_default();
        let facts = crate::profiles::MediaFacts {
            path: &facts_path,
            height: self.player.st.height as u32,
            fps: self.player.st.fps,
            stream: facts_path.contains("://"),
            hdr: !self.player.stats.hdr.is_empty() && self.player.stats.hdr != "SDR",
            on_battery: crate::power::on_battery(),
        };
        let mut eff = self.base.clone();
        self.profile = None;
        if let Some(name) = self.forced_profile.clone() {
            if let Some(p) = self.base.profiles.iter().find(|p| p.name == name) {
                if let Ok(s) = crate::profiles::apply(&eff, p) {
                    eff = s;
                    self.profile = Some(name);
                }
            }
        } else {
            for p in self.base.profiles.clone() {
                if crate::profiles::matches(&p, &facts) {
                    match crate::profiles::apply(&eff, &p) {
                        Ok(s) => {
                            eff = s;
                            self.profile = Some(p.name.clone());
                        }
                        Err(e) => self.toast(ToastKind::Warn, &e),
                    }
                    break;
                }
            }
        }
        // Per-series overrides
        if !self.prefs.upscale_preset.is_empty() {
            eff.upscaling.preset = self.prefs.upscale_preset.clone();
        }
        if let Some(fg) = self.prefs.framegen {
            eff.framegen.enabled = fg;
        }
        self.s = eff;
        self.apply_theme();
        self.player.apply_settings(&self.s);
        self.refresh_plans(false);
    }

    pub fn apply_profile_named(&mut self, name: &str) {
        if self.base.profiles.iter().any(|p| p.name.eq_ignore_ascii_case(name)) {
            self.forced_profile = self.base.profiles.iter().find(|p| p.name.eq_ignore_ascii_case(name)).map(|p| p.name.clone());
            self.recompute_effective();
            self.show_osd(format!("Profile: {name}"));
        } else {
            self.toast(ToastKind::Warn, &format!("No profile named {name}"));
        }
    }

    pub fn pending_start_set(&mut self, t: f64) {
        self.pending_start = Some(t);
    }

    pub fn current_path(&self) -> Option<String> {
        self.current.and_then(|i| self.playlist.get(i)).map(|p| p.path.clone())
    }

    pub fn has_media(&self) -> bool {
        self.current.is_some() && !self.player.st.idle
    }

    // ------------------------------------------------------------------ enhancement plans

    pub fn out_height(&self) -> u32 {
        let r = self.ctx.content_rect();
        (r.height() * self.ctx.pixels_per_point()) as u32
    }

    pub fn refresh_plans(&mut self, quiet: bool) {
        if self.ui.compare_hold {
            self.applied_up = None;
            self.applied_fg = None;
            self.player.apply_upscale(&UpscalePlan { scale: "bilinear".into(), cscale: "bilinear".into(), dscale: "bilinear".into(), ..Default::default() });
            let off = FgPlan { tier: Tier::Off, interpolation: false, tscale: "oversample".into(), video_sync: "audio".into(), vf: String::new(), needs_copy: false, target_fps: 0.0, multiplier: 1.0, status: "Compare: processing off".into(), reason: None, script: None };
            let _ = self.player.apply_framegen(&off, &self.fg_script_path, &self.s.video.hwdec);
            return;
        }
        let src_h = self.player.st.height.max(0) as u32;
        let up = enhance::plan_upscale(&self.s.upscaling, &self.caps, src_h, self.out_height());
        if !quiet && up.note.is_some() && up.note != self.up.note {
            let n = up.note.clone().unwrap();
            self.toast_id(ToastKind::Info, "upscale-note", &n, Some(("Modules", "settings-modules")));
        }
        if self.applied_up.as_ref() != Some(&up) {
            self.player.apply_upscale(&up);
            self.applied_up = Some(up.clone());
        }
        self.up = up;
        let _ = std::fs::remove_file(&self.fg_status_path);
        let plan = enhance::plan_framegen(&FgInputs {
            fg: &self.s.framegen,
            caps: &self.caps,
            source_fps: self.player.st.fps,
            display_fps: self.display_fps,
            height: src_h,
            on_battery: self.s.framegen.pause_on_battery && crate::power::on_battery(),
            script_path: &self.fg_script_path,
            status_path: &self.fg_status_path,
        });
        if self.applied_fg.as_ref() == Some(&plan) {
            self.fg = Some(plan);
            return;
        }
        self.applied_fg = Some(plan.clone());
        if let Err(e) = self.player.apply_framegen(&plan, &self.fg_script_path, &self.s.video.hwdec) {
            self.toast(ToastKind::Bad, &format!("{e}. Falling back to Blend."));
            let mut fb = plan.clone();
            fb.vf.clear();
            fb.interpolation = true;
            fb.tier = Tier::Blend;
            fb.video_sync = "display-resample".into();
            fb.needs_copy = false;
            let _ = self.player.apply_framegen(&fb, &self.fg_script_path, &self.s.video.hwdec);
            self.fg = Some(fb);
            return;
        }
        if !quiet {
            if let Some(r) = &plan.reason {
                self.toast_id(ToastKind::Info, "fg-reason", r, None);
            }
        }
        self.fg_live = None;
        self.stepdown.reset(self.player.stats.total_drops());
        self.fg = Some(plan);
    }

    fn handle_step_down(&mut self, a: StepAction) {
        match a {
            StepAction::None => {}
            StepAction::LowerFlowScale => {
                self.s.framegen.flow_scale = (self.s.framegen.flow_scale.saturating_sub(25)).max(30);
                self.toast_id(ToastKind::Warn, "stepdown", &format!("Frames were dropping, so flow scale was lowered to {}%.", self.s.framegen.flow_scale), None);
                self.refresh_plans(true);
            }
            StepAction::PerformanceMode => {
                self.s.framegen.performance_mode = true;
                self.toast_id(ToastKind::Warn, "stepdown", "Frames were dropping, so frame generation switched to performance mode.", None);
                self.refresh_plans(true);
            }
            StepAction::LowerTier => {
                let cur = self.fg.as_ref().map(|f| f.tier).unwrap_or(Tier::Off);
                let next = cur.lighter();
                if next == Tier::Off {
                    self.s.framegen.enabled = false;
                } else {
                    self.s.framegen.tier = next.id().into();
                }
                self.toast_id(ToastKind::Warn, "stepdown", &format!("GPU too busy: frame generation stepped down to {}.", next.label()), Some(("Settings", "settings-framegen")));
                self.refresh_plans(true);
            }
            StepAction::LowerUpscale => {
                if let Some(l) = enhance::lighter_upscale(&self.s.upscaling.preset) {
                    self.s.upscaling.preset = l.into();
                    self.toast_id(ToastKind::Warn, "stepdown", &format!("Frames were dropping, so upscaling switched to {}.", enhance::upscale_preset(l).name), None);
                    self.refresh_plans(true);
                }
            }
        }
    }

    // ------------------------------------------------------------------ opening

    pub fn open_paths(&mut self, paths: Vec<PathBuf>, replace: bool) {
        if paths.is_empty() {
            return;
        }
        let mut items: Vec<PlItem> = vec![];
        let mut start_at = 0usize;
        let single_file = paths.len() == 1 && paths[0].is_file();
        for p in &paths {
            let s = p.to_string_lossy().to_string();
            if s.contains("://") {
                items.push(PlItem { path: s.clone(), title: s.clone(), label: "Stream".into(), ..Default::default() });
            } else if p.is_dir() {
                let mut files: Vec<PathBuf> = std::fs::read_dir(p).map(|r| r.flatten().map(|e| e.path()).filter(|f| f.is_file() && series::is_media(f)).collect()).unwrap_or_default();
                files.sort_by(|a, b| series::natural_cmp(&a.to_string_lossy(), &b.to_string_lossy()));
                items.extend(files.into_iter().map(|f| self.item_for(&f)));
            } else if crate::series::has_ext(p, &["m3u", "m3u8"]) {
                items.extend(read_m3u(p).into_iter().map(|f| if f.contains("://") { PlItem { path: f.clone(), title: f, ..Default::default() } } else { self.item_for(Path::new(&f)) }));
            } else if crate::series::has_ext(p, crate::series::SUB_EXTS) && self.has_media() {
                let _ = self.player.cmd(&["sub-add", &s, "select"]);
                self.toast(ToastKind::Info, &format!("Loaded subtitles: {}", p.file_name().unwrap_or_default().to_string_lossy()));
                return;
            } else if single_file && self.base.playback.series_detection && series::is_media(p) {
                let ser = series::detect_series(p);
                self.series_key = ser.key.clone();
                self.series_title = ser.title.clone();
                let order = self.db.as_ref().and_then(|d| d.series_order(&ser.key));
                for it in &ser.items {
                    match it {
                        series::SeriesItem::Episode(e) => {
                            if e.path == *p {
                                start_at = items.len();
                            }
                            let mut item = self.item_for(&e.path);
                            item.label = e.parsed.label();
                            items.push(item);
                        }
                        series::SeriesItem::Gap { season, from, to } if self.base.playback.show_gaps => {
                            let s = season.map(|s| format!("S{s:02}")).unwrap_or_default();
                            let range = if from == to { format!("E{:02}", *from as u32) } else { format!("E{:02}–E{:02}", *from as u32, *to as u32) };
                            items.push(PlItem { gap: Some(format!("Missing {s}{range}")), ..Default::default() });
                        }
                        _ => {}
                    }
                }
                if let Some(order) = order {
                    let cur = items.get(start_at).map(|i| i.path.clone());
                    items.sort_by_key(|i| order.iter().position(|o| *o == i.path).unwrap_or(usize::MAX));
                    if let Some(c) = cur {
                        start_at = items.iter().position(|i| i.path == c).unwrap_or(0);
                    }
                }
                // "Continue S01E07?" when opening an earlier episode of a known series.
                if let Some(last) = self.db.as_ref().and_then(|d| d.series_resume(&ser.key)) {
                    if last.path != p.to_string_lossy() && !last.watched && last.position > 10.0 {
                        let label = if last.label.is_empty() { last.title.clone() } else { last.label.clone() };
                        self.toast_id(ToastKind::Info, "continue", &format!("You were watching {label} last time."), Some(("Continue", &format!("open {}", last.path))));
                    }
                }
            } else {
                items.push(self.item_for(p));
            }
        }
        if let Some(p) = paths.first().and_then(|p| p.parent()) {
            self.base.general.last_folder = p.display().to_string();
        }
        if items.iter().all(|i| i.gap.is_some()) {
            self.toast(ToastKind::Warn, "Nothing playable found there.");
            return;
        }
        if replace || self.playlist.is_empty() {
            if paths.len() != 1 || !single_file {
                self.series_key.clear();
                self.series_title.clear();
            }
            self.playlist = items;
            while self.playlist.get(start_at).map(|i| i.gap.is_some()).unwrap_or(false) {
                start_at += 1;
            }
            self.play_index(start_at);
        } else {
            let added = items.len();
            self.playlist.extend(items);
            self.toast(ToastKind::Info, &format!("Added {added} to the playlist"));
        }
        self.persist_session();
    }

    fn item_for(&self, p: &Path) -> PlItem {
        let name = p.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
        let parsed = series::parse_name(&name);
        let title = if parsed.episode.is_some() { format!("{} {}", parsed.title, parsed.label()) } else { p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or(name.clone()) };
        PlItem { path: p.to_string_lossy().into_owned(), title, label: parsed.label(), missing: !p.exists(), ..Default::default() }
    }

    pub fn open_url(&mut self, url: &str) {
        let url = url.trim();
        if url.is_empty() {
            return;
        }
        let scheme = url.split("://").next().unwrap_or("");
        if url.contains("://") && !self.s.streaming.allowed_protocols.split(',').any(|p| p.trim().eq_ignore_ascii_case(scheme)) && !["http", "https"].contains(&scheme) {
            self.toast(ToastKind::Warn, &format!("The {scheme}:// protocol isn't in your allowed list (Settings › Streaming)."));
            return;
        }
        if url.starts_with("xen1-") || url.starts_with("xen://") {
            self.pui.form_code = url.into();
            self.ui.dialog = Dialog::JoinParty;
            return;
        }
        self.open_paths(vec![PathBuf::from(url)], true);
    }

    pub fn play_index(&mut self, i: usize) {
        self.save_position(true);
        let Some(item) = self.playlist.get(i).cloned() else { return };
        if item.gap.is_some() {
            return self.play_index(i + 1);
        }
        if !item.is_url() && !Path::new(&item.path).exists() {
            self.playlist[i].missing = true;
            self.toast(ToastKind::Warn, &format!("{} is missing (drive disconnected or file moved). Skipped.", item.title));
            if i + 1 < self.playlist.len() {
                return self.play_index(i + 1);
            }
            return;
        }
        self.current = Some(i);
        self.up_next = None;
        self.resume_offer = None;
        self.skip_target = None;
        // Identify the file: partial hash for local files, normalized URL for streams.
        let id = if item.is_url() { crate::hash::url_identity(&item.path) } else { crate::hash::partial_hash(Path::new(&item.path)).unwrap_or_else(|_| crate::hash::url_identity(&item.path)) };
        let mut start = self.pending_start.take();
        if let Some(db) = &self.db {
            if self.base.general.history && !self.base.general.incognito && !self.excluded(&item.path) {
                let prev = db.get(&id);
                if self.base.playback.resume && start.is_none() {
                    if let Some(p) = &prev {
                        if !p.watched && p.position > 10.0 && (p.duration <= 0.0 || p.position < p.duration - 30.0) {
                            start = Some(p.position);
                            self.resume_offer = Some((p.position, self.time + 5.0));
                        }
                    }
                }
                db.touch(&HistoryEntry {
                    id: id.clone(),
                    path: item.path.clone(),
                    title: item.title.clone(),
                    duration: prev.as_ref().map(|p| p.duration).unwrap_or(0.0),
                    series_key: self.series_key.clone(),
                    label: item.label.clone(),
                    is_stream: item.is_url(),
                    ..Default::default()
                });
            }
            self.prefs = if self.series_key.is_empty() { SeriesPrefs::default() } else { db.series_prefs(&self.series_key) };
        }
        self.file_id = Some(id.clone());
        self.player.load(&item.path, start);
        if !self.prefs.sub_lang.is_empty() || !self.prefs.audio_lang.is_empty() {
            // Smart track matching by language: mpv picks the first track matching the list.
            if !self.prefs.audio_lang.is_empty() {
                let _ = self.player.set("alang", &format!("{},{}", self.prefs.audio_lang, self.s.audio.preferred_languages));
            }
            if !self.prefs.sub_lang.is_empty() {
                let _ = self.player.set("slang", &format!("{},{}", self.prefs.sub_lang, self.s.subtitles.preferred_languages));
            }
        }
        if let Some(v) = self.prefs.sub_visible {
            self.player.set_flag("sub-visibility", v);
        }
        if self.prefs.sub_delay != 0.0 {
            self.player.set_f64("sub-delay", self.prefs.sub_delay);
        }
        if self.prefs.audio_delay != 0.0 {
            self.player.set_f64("audio-delay", self.prefs.audio_delay);
        }
        if let Some(p) = &self.party {
            if p.is_host {
                p.action(Action::Item(item.path.clone()), 0.0, false);
            }
        }
        self.ctx.send_viewport_cmd(egui::ViewportCommand::Title(format!("{} · Xen", item.title)));
        self.persist_session();
    }

    fn excluded(&self, path: &str) -> bool {
        self.base.general.excluded_folders.iter().any(|f| !f.is_empty() && path.starts_with(f.as_str()))
    }

    pub fn next(&mut self, dir: i64) {
        let Some(c) = self.current else { return };
        let mut i = c as i64 + dir;
        while i >= 0 && (i as usize) < self.playlist.len() {
            if self.playlist[i as usize].gap.is_none() {
                self.play_index(i as usize);
                return;
            }
            i += dir;
        }
        self.show_osd(if dir > 0 { "End of playlist" } else { "Start of playlist" });
    }

    pub fn save_position(&mut self, force: bool) {
        let (Some(db), Some(id)) = (&self.db, &self.file_id) else { return };
        if !self.base.general.history || self.base.general.incognito {
            return;
        }
        let st = &self.player.st;
        if !st.loaded || st.duration <= 0.0 && !force {
            return;
        }
        let watched = st.duration > 0.0 && st.time / st.duration * 100.0 >= self.base.playback.watched_percent;
        let pos = if watched { 0.0 } else { st.time };
        db.save_position(id, pos, st.duration, watched);
        if let Some(c) = self.current {
            if let Some(item) = self.playlist.get_mut(c) {
                item.progress = if st.duration > 0.0 { (st.time / st.duration) as f32 } else { 0.0 };
                item.watched |= watched;
            }
        }
        db.kv_set("session_pos", &format!("{:.2}", st.time));
    }

    pub fn persist_session(&self) {
        if let Some(db) = &self.db {
            let list: Vec<String> = self.playlist.iter().filter(|p| p.gap.is_none()).map(|p| p.path.clone()).collect();
            db.save_playlist("_session", &list);
            let idx = self.current.and_then(|c| self.playlist.get(c)).and_then(|cur| list.iter().position(|p| *p == cur.path)).unwrap_or(0);
            db.kv_set("session_index", &idx.to_string());
        }
    }

    fn save_series_prefs(&mut self) {
        if self.series_key.is_empty() {
            return;
        }
        let st = &self.player.st;
        let sel = |kind: &str| st.tracks.iter().find(|t| t.kind == kind && t.selected).cloned();
        if let Some(a) = sel("audio") {
            self.prefs.audio_lang = a.lang.unwrap_or_default();
            self.prefs.audio_title = a.title.unwrap_or_default();
        }
        match sel("sub") {
            Some(s) => {
                self.prefs.sub_lang = s.lang.unwrap_or_default();
                self.prefs.sub_title = s.title.unwrap_or_default();
                self.prefs.sub_visible = Some(true);
            }
            None if st.tracks.iter().any(|t| t.kind == "sub") => self.prefs.sub_visible = Some(false),
            None => {}
        }
        self.prefs.sub_delay = st.sub_delay;
        self.prefs.audio_delay = st.audio_delay;
        if let Some(db) = &self.db {
            db.set_series_prefs(&self.series_key, &self.series_title, &self.prefs);
        }
    }

    // ------------------------------------------------------------------ per-frame logic

    pub fn tick(&mut self, frame_dt: f32) {
        self.time = self.ctx.input(|i| i.time);
        // Display refresh estimate from vsync'd frame intervals while continuously repainting.
        if self.has_media() && !self.player.st.paused && frame_dt > 0.002 && frame_dt < 0.05 {
            self.dt_samples.push(frame_dt);
            if self.dt_samples.len() >= 120 {
                let mut v = std::mem::take(&mut self.dt_samples);
                v.sort_by(|a, b| a.total_cmp(b));
                let hz = 1.0 / v[60] as f64;
                let snapped = [23.976, 24.0, 25.0, 29.97, 30.0, 48.0, 50.0, 59.94, 60.0, 72.0, 75.0, 90.0, 100.0, 119.88, 120.0, 144.0, 165.0, 170.0, 240.0]
                    .iter()
                    .copied()
                    .min_by(|a, b| (a - hz).abs().total_cmp(&(b - hz).abs()))
                    .unwrap_or(hz);
                if (snapped - self.display_fps).abs() > 0.5 && (snapped - hz).abs() < 4.0 {
                    self.display_fps = snapped;
                    self.player.stats.display_fps = snapped;
                    let _ = self.player.set("display-fps-override", &format!("{snapped}"));
                    let _ = self.player.set("override-display-fps", &format!("{snapped}"));
                    if self.s.framegen.enabled {
                        self.refresh_plans(true);
                    }
                }
            }
        }

        for ev in self.player.poll() {
            match ev {
                MpvEvent::FileLoaded => self.on_file_loaded(),
                MpvEvent::VideoReconfig => {
                    // Source size known now: profiles and "upscale only below display" depend on it.
                    // Only react to real source changes: applying filters itself triggers reconfigs.
                    let st = &self.player.st;
                    let src = (st.width, st.height, (st.fps * 1000.0) as i64);
                    if src != self.last_source && st.width > 0 {
                        self.last_source = src;
                        self.recompute_effective();
                    }
                }
                MpvEvent::EndFile { reason, error } => {
                    if reason == crate::mpv::END_FILE_ERROR {
                        let name = self.current.and_then(|c| self.playlist.get(c)).map(|i| i.title.clone()).unwrap_or_default();
                        let msg = error.unwrap_or_default();
                        let hint = if msg.contains("unrecognized") || msg.contains("format") {
                            "The file may be damaged or not a video."
                        } else if msg.contains("loading failed") && self.current_path().map(|p| p.contains("://")).unwrap_or(false) {
                            "The link couldn't be opened. It may need a newer yt-dlp (Settings › Modules), a login, or it's blocked in your region."
                        } else {
                            "Try another file, or see Help › Logs."
                        };
                        self.toast(ToastKind::Bad, &format!("Couldn't play {name}: {msg}. {hint}"));
                    }
                }
                MpvEvent::Property { name, .. } if name == "track-list" || name == "sub-delay" || name == "audio-delay" => {
                    if self.player.st.loaded {
                        self.save_series_prefs();
                    }
                }
                MpvEvent::Property { name, .. } if name == "eof-reached" && self.player.st.eof => self.on_eof(),
                MpvEvent::Property { name, .. } if name == "pause" => self.save_position(true),
                MpvEvent::Seek => {}
                _ => {}
            }
        }
        if self.player.hwdec_failed_notice {
            self.player.hwdec_failed_notice = false;
            if self.s.video.hwdec != "off" {
                self.toast_id(ToastKind::Info, "hwdec", "Hardware decoding failed for this file, using CPU. Playback continues.", None);
            }
        }

        let now = self.time;
        if now - self.last_save > 5.0 && self.has_media() && !self.player.st.paused {
            self.last_save = now;
            self.save_position(false);
        }
        if now - self.last_tick >= 1.0 {
            self.last_tick = now;
            self.player.sample_stats();
            if self.has_media() && !self.player.st.paused {
                let fg_active = self.fg.as_ref().map(|f| f.tier != Tier::Off).unwrap_or(false);
                let up_active = !self.up.shaders.is_empty();
                let drops = self.player.stats.total_drops();
                let a = self.stepdown.tick(drops, self.player.stats.source_fps.max(24.0), &self.s.framegen, fg_active, up_active && self.s.upscaling.auto_step_down);
                self.handle_step_down(a);
            }
            if self.fg_live.is_none() && self.fg.as_ref().map(|f| f.script.is_some()).unwrap_or(false) {
                self.fg_live = enhance::read_vs_status(&self.fg_status_path);
                if let Some((used, note)) = &self.fg_live {
                    if used == "passthrough" || !note.is_empty() {
                        let n = if note.is_empty() { "Frame generation plugins weren't found; playing without generated frames.".into() } else { note.clone() };
                        self.toast_id(ToastKind::Warn, "fg-live", &n, Some(("Modules", "settings-modules")));
                    }
                }
            }
            if let Some(Ok(new)) = self.cfg_file.poll_changed() {
                self.base = new;
                self.keymap = commands::keymap(&self.base.keys);
                self.recompute_effective();
                self.show_osd("Settings reloaded");
            }
            self.ui.raw_error = match crate::config::parse_settings(&self.ui.raw_config) {
                Ok(_) => String::new(),
                Err(e) => e,
            };
            if let Some(p) = &self.party {
                p.report(self.player.st.time, self.player.st.buffering || !self.player.st.loaded);
            }
            // Skip intro / credits from chapter titles.
            self.skip_target = self.find_skip();
            // Sleep timer: "stop after this episode" handled at EOF.
            if self.base.general.check_updates {
                self.maybe_check_updates(false);
            }
        }
        if let Some(until) = self.up_next {
            if now >= until {
                self.up_next = None;
                self.next(1);
            }
        }
        self.toasts.retain(|t| t.until > now);
        if self.osd.as_ref().map(|o| o.1 < now).unwrap_or(false) {
            self.osd = None;
        }
        self.poll_party();
        self.poll_bg();
        self.poll_ipc();
        self.poll_jobs();
    }

    fn find_skip(&self) -> Option<(String, f64)> {
        if !self.base.playback.show_skip_intro {
            return None;
        }
        let st = &self.player.st;
        let re = regex::Regex::new(r"(?i)^(op|opening|intro|ed|ending|credits|outro|preview|next episode)\b").ok()?;
        for (i, c) in st.chapters.iter().enumerate() {
            let title = c.title.clone().unwrap_or_default();
            let end = st.chapters.get(i + 1).map(|n| n.time).unwrap_or(st.duration);
            if re.is_match(title.trim()) && st.time >= c.time && st.time < end - 1.0 {
                let label = if title.to_lowercase().starts_with("op") || title.to_lowercase().contains("intro") { "Skip opening" } else { "Skip credits" };
                if self.prefs.auto_skip_intro {
                    return Some(("auto".into(), end));
                }
                return Some((label.into(), end));
            }
        }
        None
    }

    fn on_file_loaded(&mut self) {
        self.player.file_loaded_pending = false;
        if let Some((pos, _)) = self.resume_offer {
            self.toast_id(ToastKind::Info, "resume", &format!("Resumed at {}", fmt_time(pos)), Some(("Start over", "seek-absolute 0")));
        }
        if self.base.playback.info_on_open {
            self.ui.info_until = self.time + 4.0;
        }
        if let Some(db) = &self.db {
            if let Some(id) = &self.file_id {
                db.save_position(id, self.player.st.time, self.player.st.duration, false);
            }
        }
        if self.base.advanced.stats_csv && self.player.stats.csv.is_none() {
            let p = self.paths.logs.join(format!("stats-{}.csv", crate::db::now()));
            if let Ok(mut f) = std::fs::File::create(&p) {
                use std::io::Write;
                let _ = writeln!(f, "unix_time,source_fps,output_fps,decoder_drops,vo_drops,mistimed,frame_ms_avg,frame_ms_max,frame_ms_last");
                self.player.stats.csv = Some(f);
            }
        }
    }

    fn on_eof(&mut self) {
        self.save_position(true);
        if let (Some(db), Some(id)) = (&self.db, &self.file_id) {
            db.set_watched(id, true);
        }
        if let Some(c) = self.current {
            if let Some(i) = self.playlist.get_mut(c) {
                i.watched = true;
            }
        }
        if self.sleep_after_this {
            self.sleep_after_this = false;
            let _ = self.player.cmd(&["stop"]);
            self.show_osd("Stopped after this episode");
            return;
        }
        if self.party.as_ref().map(|p| !p.is_host).unwrap_or(false) {
            return; // guests follow the host
        }
        match self.base.playback.end_of_file.as_str() {
            "loop" => {
                let _ = self.player.cmd(&["seek", "0", "absolute"]);
                let _ = self.player.set("pause", "no");
            }
            "stop" => {}
            "close" => self.quit_requested = true,
            _ => {
                let has_next = self.current.map(|c| self.playlist.iter().skip(c + 1).any(|i| i.gap.is_none())).unwrap_or(false);
                if has_next && self.base.playback.auto_next {
                    self.up_next = Some(self.time + self.base.playback.up_next_seconds as f64);
                }
            }
        }
    }

    // ------------------------------------------------------------------ party

    pub fn poll_party(&mut self) {
        let Some(p) = &self.party else { return };
        let events: Vec<xen::Event> = p.events.try_iter().collect();
        let is_host = p.is_host;
        for e in events {
            match e {
                xen::Event::Started { code, link, fingerprint, reachability } => {
                    self.pui.code = code;
                    self.pui.link = link;
                    self.pui.fingerprint = fingerprint;
                    self.pui.reach = reachability;
                    self.ui.dock = Some(Dock::Party);
                }
                xen::Event::Joined { party, same_file } => {
                    self.pui.party_name = party.clone();
                    self.ui.dock = Some(Dock::Party);
                    self.toast(ToastKind::Person, &format!("Joined {party}"));
                    if !same_file {
                        self.toast_id(ToastKind::Warn, "party-file", "Your file differs from the host's (another cut or frame rate?). Sync may be off.", None);
                    }
                }
                xen::Event::State { state, by } => {
                    if !is_host {
                        self.apply_party_state(&state);
                    }
                    if !by.is_empty() && self.s.xen.attribution_toasts && by != self.pui_me() {
                        if state.version != self.pui.last_state_version {
                            let what = if state.paused { "paused" } else { "pressed play" };
                            self.toast(ToastKind::Person, &format!("{by} {what}"));
                        }
                    }
                    self.pui.last_state_version = state.version;
                }
                xen::Event::Correct(c) => match c {
                    xen::Correction::Speed(x) => self.player.set_f64("speed", x),
                    xen::Correction::Seek(t) => {
                        let _ = self.player.cmd(&["seek", &format!("{t:.3}"), "absolute+exact"]);
                        self.player.set_f64("speed", self.pui.base_speed);
                    }
                    xen::Correction::None => {}
                },
                xen::Event::Members(m) => self.pui.members = m,
                xen::Event::Chat(line) => {
                    if self.ui.dock != Some(Dock::Party) {
                        self.pui.unread += 1;
                    }
                    if let Some(db) = &self.db {
                        if is_host && !line.system {
                            db.add_chat(&self.pui.party_id, &line.from, &line.text);
                        }
                    }
                    self.pui.chat.push(line);
                    if self.pui.chat.len() > 500 {
                        self.pui.chat.remove(0);
                    }
                }
                xen::Event::Reaction { from, emoji } => {
                    let x = 0.15 + (self.pui.reactions.len() % 7) as f32 * 0.1;
                    self.pui.reactions.push((from, emoji, self.time, x));
                }
                xen::Event::Waiting(names) => {
                    if !names.is_empty() && !self.player.st.paused {
                        self.player.set_flag("pause", true);
                    } else if names.is_empty() && !self.pui.waiting.is_empty() {
                        self.player.set_flag("pause", false);
                    }
                    self.pui.waiting = names;
                }
                xen::Event::Ended(reason) => {
                    self.toast(ToastKind::Info, &reason);
                    self.party = None;
                    self.pui = PartyUi { base_speed: 1.0, ..Default::default() };
                    self.player.set_f64("speed", 1.0);
                    return;
                }
                xen::Event::Error(e) => self.toast(ToastKind::Bad, &e),
            }
        }
        let t = self.time;
        self.pui.reactions.retain(|r| t - r.2 < 3.2);
    }

    fn pui_me(&self) -> String {
        self.party.as_ref().map(|p| p.me.clone()).unwrap_or_default()
    }

    fn apply_party_state(&mut self, st: &xen::PlayState) {
        // Item: find the same file name in our playlist.
        if !st.item.is_empty() {
            let want = Path::new(&st.item).file_name().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default();
            let cur = self.current_path().and_then(|p| Path::new(&p).file_name().map(|s| s.to_string_lossy().to_lowercase())).unwrap_or_default();
            if !want.is_empty() && want != cur {
                if let Some(i) = self.playlist.iter().position(|p| Path::new(&p.path).file_name().map(|s| s.to_string_lossy().to_lowercase()) == Some(want.clone())) {
                    self.pending_start = Some(st.position);
                    self.play_index(i);
                } else {
                    self.toast_id(ToastKind::Warn, "party-item", &format!("The host is playing {want}. Open your copy to follow along."), Some(("Open file", "open-file")));
                }
            }
        }
        self.pui.base_speed = st.speed;
        self.player.set_f64("speed", st.speed);
        self.player.set_flag("pause", st.paused);
        let off = 0.0; // the guest loop applies clock offset for drift; jumps here use the state's own position
        let target = if st.paused { st.position } else { st.position + off };
        if (self.player.st.time - target).abs() > 0.5 {
            let _ = self.player.cmd(&["seek", &format!("{target:.3}"), "absolute+exact"]);
        }
    }

    pub fn start_party(&mut self) {
        if !self.s.xen.notice_seen {
            self.base.xen.notice_seen = true;
            self.save_settings();
        }
        let nick = if self.base.xen.nickname.is_empty() { "Host".to_string() } else { self.base.xen.nickname.clone() };
        let name = if self.pui.form_name.trim().is_empty() { format!("{nick}'s party") } else { self.pui.form_name.trim().to_string() };
        let st = xen::PlayState {
            version: 0,
            item: self.current_path().unwrap_or_default(),
            position: self.player.st.time,
            paused: self.player.st.paused,
            speed: self.player.st.speed.max(0.1),
            at: 0.0,
        };
        let opts = xen::HostOptions {
            party: name.clone(),
            password: self.pui.form_password.clone(),
            nick,
            color: self.base.xen.color.clone(),
            port: self.base.xen.port,
            max_guests: self.base.xen.max_guests,
            everyone_controls: self.base.xen.everyone_controls,
            wait_for_everyone: self.base.xen.wait_for_everyone,
            file_hash: self.file_id.clone().unwrap_or_default(),
            upnp: self.base.xen.upnp,
        };
        match Party::host(opts, st) {
            Ok(p) => {
                self.pui.party_name = name;
                self.pui.party_id = format!("party-{}", crate::db::now());
                self.party = Some(p);
                self.ui.dialog = Dialog::None;
                // Keep the computer awake while hosting (SPEC §22.6).
                let _ = self.player.set("stop-screensaver", "always");
            }
            Err(e) => self.toast(ToastKind::Bad, &e),
        }
    }

    pub fn join_party(&mut self) {
        let nick = if self.base.xen.nickname.is_empty() { "Guest".to_string() } else { self.base.xen.nickname.clone() };
        match Party::join(&self.pui.form_code, nick, self.base.xen.color.clone(), self.pui.form_password.clone(), self.file_id.clone().unwrap_or_default()) {
            Ok(p) => {
                self.party = Some(p);
                self.ui.dialog = Dialog::None;
            }
            Err(e) => self.toast(ToastKind::Bad, &e),
        }
    }

    /// Route a local control through the party when in one.
    fn party_action(&self, a: Action) {
        if let Some(p) = &self.party {
            p.action(a, self.player.st.time, self.player.st.paused);
        }
    }

    // ------------------------------------------------------------------ updates

    fn upd_pending_whats_new(&mut self) -> bool {
        let cur = updater::CURRENT.to_string();
        let seen = self.base.general.last_seen_version.clone();
        if seen != cur {
            self.base.general.last_seen_version = cur;
            let _ = self.cfg_file.save(&self.base);
            return !seen.is_empty();
        }
        false
    }

    pub fn maybe_check_updates(&mut self, manual: bool) {
        if self.upd.checking {
            return;
        }
        let now = crate::db::now() as u64;
        if !manual && (!self.base.general.check_updates || now.saturating_sub(self.base.general.last_update_check) < 24 * 3600) {
            return;
        }
        self.upd.checking = true;
        self.upd.manual = manual;
        self.base.general.last_update_check = now;
        let _ = self.cfg_file.save(&self.base);
        let tx = self.bg_tx.clone();
        let beta = self.base.general.beta_channel;
        let ctx = self.ctx.clone();
        std::thread::spawn(move || {
            let r = updater::check(beta);
            let _ = tx.send(Bg::UpdateChecked(r, manual));
            ctx.request_repaint();
        });
    }

    pub fn download_update(&mut self) {
        let Some(u) = self.upd.found.clone() else { return };
        if !self.install_kind.self_updates() {
            crate::util::open_external(&u.page);
            return;
        }
        self.upd.downloading = true;
        self.upd.progress = Arc::new(Default::default());
        let (tx, dir, prog, ctx) = (self.bg_tx.clone(), self.paths.updates.clone(), self.upd.progress.clone(), self.ctx.clone());
        std::thread::spawn(move || {
            let r = updater::download(&u, &dir, &prog);
            let _ = tx.send(Bg::UpdateDownloaded(r));
            ctx.request_repaint();
        });
    }

    fn poll_bg(&mut self) {
        while let Ok(m) = self.bg_rx.try_recv() {
            match m {
                Bg::UpdateChecked(r, manual) => {
                    self.upd.checking = false;
                    match r {
                        Ok(Some(u)) => {
                            let skipped = !manual && u.version.to_string() == self.base.general.skipped_version;
                            if !skipped {
                                self.upd.found = Some(u.clone());
                                if self.base.general.auto_install && self.install_kind.self_updates() && u.asset.is_some() {
                                    self.download_update();
                                    self.toast_id(ToastKind::Info, "update", &format!("Xen {} is downloading. It installs when you quit.", u.version), Some(("Details", "update-dialog")));
                                } else {
                                    self.toast_id(ToastKind::Info, "update", &format!("Xen {} is available.", u.version), Some(("See what's new", "update-dialog")));
                                }
                            }
                        }
                        Ok(None) => {
                            if manual {
                                self.toast(ToastKind::Info, &format!("You have the latest version ({}).", updater::CURRENT));
                            }
                        }
                        Err(e) => {
                            self.upd.error = Some(e.clone());
                            if manual {
                                self.toast(ToastKind::Warn, &format!("Couldn't check for updates: {e}"));
                            }
                        }
                    }
                }
                Bg::UpdateDownloaded(r) => {
                    self.upd.downloading = false;
                    match r {
                        Ok(p) => {
                            self.upd.ready = Some(p);
                            self.toast_id(ToastKind::Info, "update", "Update downloaded and verified. It installs when you quit.", Some(("Restart now", "update-restart")));
                        }
                        Err(e) => self.toast(ToastKind::Bad, &format!("Update download failed: {e}")),
                    }
                }
                Bg::Hashed(_, _) => {}
            }
        }
    }

    pub fn on_exit(&mut self) {
        self.save_position(true);
        self.persist_session();
        if let Some(db) = &self.db {
            db.kv_set("clean_exit", "1");
        }
        if let Some(p) = &self.party {
            p.end();
        }
        let _ = self.cfg_file.save(&self.base);
        if self.install_kind.self_updates() {
            if let Some((file, _)) = updater::pending(&self.paths.updates) {
                if let Err(e) = updater::spawn_installer(&self.paths.updates, &file, self.restart_after_update) {
                    log::error!("update: {e}");
                }
            }
        }
    }

    // ------------------------------------------------------------------ IPC

    fn poll_ipc(&mut self) {
        let Some(rx) = &self.ipc else { return };
        let reqs: Vec<_> = rx.try_iter().collect();
        for r in reqs {
            let reply = self.handle_ipc(&r.body);
            let _ = r.reply.send(reply);
        }
    }

    fn handle_ipc(&mut self, body: &serde_json::Value) -> serde_json::Value {
        use serde_json::json;
        if let Some(open) = body.get("open").and_then(|v| v.as_array()) {
            let paths: Vec<PathBuf> = open.iter().filter_map(|v| v.as_str()).map(PathBuf::from).collect();
            let mode = body.get("mode").and_then(|m| m.as_str()).unwrap_or(&self.base.general.single_instance).to_string();
            self.open_paths(paths, mode != "append");
            self.ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
            return json!({"error": "success"});
        }
        let Some(cmd) = body.get("command").and_then(|v| v.as_array()) else { return json!({"error": "expected {\"command\": [...]}"}) };
        let words: Vec<String> = cmd.iter().map(|v| v.as_str().map(String::from).unwrap_or_else(|| v.to_string())).collect();
        match words.first().map(String::as_str) {
            Some("get_property") => {
                let name = words.get(1).cloned().unwrap_or_default();
                let data = match name.as_str() {
                    "xen-stats" => {
                        let s = &self.player.stats;
                        json!({"source_fps": s.source_fps, "output_fps": s.output_fps, "drops": s.total_drops(), "framegen": self.fg.as_ref().map(|f| f.status.clone())})
                    }
                    "xen-party" => json!({"active": self.party.is_some(), "members": self.pui.members.iter().map(|m| json!({"nick": m.nick, "offset_ms": m.offset_ms})).collect::<Vec<_>>()}),
                    _ => match self.player.get_str(&name) {
                        Some(v) => serde_json::from_str(&v).unwrap_or(json!(v)),
                        None => return json!({"error": "property unavailable"}),
                    },
                };
                json!({"data": data, "error": "success"})
            }
            Some("set_property") => {
                let (n, v) = (words.get(1).cloned().unwrap_or_default(), words.get(2).cloned().unwrap_or_default());
                match self.player.set(&n, &v) {
                    Ok(()) => json!({"error": "success"}),
                    Err(e) => json!({"error": e}),
                }
            }
            Some(_) => {
                self.run(&words.join(" "));
                json!({"error": "success"})
            }
            None => json!({"error": "empty command"}),
        }
    }

    fn poll_jobs(&mut self) {
        let mut done = vec![];
        for (i, j) in self.jobs.iter().enumerate() {
            match j.state() {
                tools::JobState::Running => {}
                s => done.push((i, j.title.clone(), s)),
            }
        }
        for (i, title, s) in done.into_iter().rev() {
            self.jobs.remove(i);
            match s {
                tools::JobState::Done(p) => self.toast_id(ToastKind::Info, &format!("job-{}", p.display()), &format!("{title} finished: {}", p.file_name().unwrap_or_default().to_string_lossy()), Some(("Show in folder", &format!("reveal {}", p.display())))),
                tools::JobState::Failed(e) => self.toast(ToastKind::Bad, &format!("{title} failed. {e}")),
                tools::JobState::Cancelled => self.toast(ToastKind::Info, &format!("{title} cancelled")),
                tools::JobState::Running => {}
            }
        }
    }

    // ------------------------------------------------------------------ commands

    pub fn run(&mut self, line: &str) {
        let words = commands::split_words(line);
        let Some(head) = words.first().map(String::as_str) else { return };
        let arg = |i: usize| words.get(i).cloned().unwrap_or_default();
        let argf = |i: usize| words.get(i).and_then(|w| w.parse::<f64>().ok()).unwrap_or(0.0);
        self.ui.last_activity = self.time;
        match head {
            "toggle-pause" => {
                if !self.has_media() {
                    if let Some(c) = self.current {
                        self.play_index(c);
                    }
                    return;
                }
                let now_paused = !self.player.st.paused;
                self.player.set_flag("pause", now_paused);
                self.party_action(if now_paused { Action::Pause } else { Action::Play });
                self.show_osd(if now_paused { "Paused" } else { "Playing" });
            }
            "stop" => {
                self.save_position(true);
                let _ = self.player.cmd(&["stop"]);
                self.current = None;
            }
            "seek" => {
                let d = argf(1);
                let _ = self.player.cmd(&["seek", &format!("{d}"), "relative"]);
                let t = (self.player.st.time + d).clamp(0.0, self.player.st.duration.max(0.0));
                self.party_action(Action::Seek(t));
                self.show_osd(format!("{} / {}", fmt_time(t), fmt_time(self.player.st.duration)));
            }
            "seek-absolute" => {
                let t = argf(1);
                let _ = self.player.cmd(&["seek", &format!("{t}"), "absolute"]);
                self.party_action(Action::Seek(t));
                self.resume_offer = None;
                self.toasts.retain(|t| t.id != "resume");
            }
            "seek-percent" => {
                let t = self.player.st.duration * argf(1) / 100.0;
                let _ = self.player.cmd(&["seek", &format!("{}", argf(1)), "absolute-percent"]);
                self.party_action(Action::Seek(t));
                self.show_osd(format!("{}%", argf(1)));
            }
            "frame-step" | "frame-back-step" => {
                let _ = self.player.cmd(&[head]);
                self.party_action(Action::Pause);
            }
            "playlist-next" => self.next(1),
            "playlist-prev" => self.next(-1),
            "play-index" => self.play_index(argf(1) as usize),
            "set" | "add" | "cycle" | "cycle-values" => {
                let r = self.player.cmd_str(line);
                if let Err(e) = r {
                    self.toast(ToastKind::Warn, &e);
                    return;
                }
                let prop = arg(1);
                if prop == "speed" {
                    let sp = self.player.get_f64("speed").unwrap_or(1.0);
                    self.pui.base_speed = sp;
                    self.party_action(Action::Speed(sp));
                    self.show_osd(format!("Speed {sp:.2}×"));
                } else if prop == "volume" {
                    let v = self.player.get_f64("volume").unwrap_or(0.0);
                    self.base.audio.volume = v;
                    self.show_osd(if v > 100.0 { format!("Volume {v:.0}% · boost") } else { format!("Volume {v:.0}%") });
                } else if prop == "mute" {
                    let m = self.player.get_str("mute").unwrap_or_default();
                    self.base.audio.muted = m == "yes";
                    self.show_osd(if m == "yes" { "Muted" } else { "Sound on" });
                } else if prop == "sub" || prop == "audio" || prop == "secondary-sid" {
                    let label = self.player.st.tracks.iter().find(|t| t.selected && t.kind == if prop == "audio" { "audio" } else { "sub" }).map(|t| t.label()).unwrap_or_else(|| "Off".into());
                    self.show_osd(format!("{}: {label}", if prop == "audio" { "Audio" } else { "Subtitles" }));
                } else if let Some(v) = self.player.get_str(&prop) {
                    self.show_osd(format!("{prop}: {v}"));
                }
            }
            "sub-delay" => {
                let step = if self.ctx.input(|i| i.modifiers.alt) { self.s.subtitles.fine_step_ms } else { self.s.subtitles.step_ms } as f64 / 1000.0;
                let v = match arg(1).as_str() {
                    "+" => self.player.st.sub_delay + step,
                    "-" => self.player.st.sub_delay - step,
                    x => x.parse().unwrap_or(0.0),
                };
                self.player.set_f64("sub-delay", v);
                self.show_osd(format!("Subtitle delay {:+.0} ms", v * 1000.0));
            }
            "sub-seek" => {
                let _ = self.player.cmd(&["sub-seek", &arg(1)]);
            }
            "ab-loop" => {
                let _ = self.player.cmd(&["ab-loop"]);
                let a = self.player.get_str("ab-loop-a").unwrap_or_default();
                let b = self.player.get_str("ab-loop-b").unwrap_or_default();
                self.show_osd(match (a.as_str(), b.as_str()) {
                    ("no", _) => "A-B loop cleared".to_string(),
                    (_, "no") => "Loop start set (A)".to_string(),
                    _ => "A-B loop on".to_string(),
                });
            }
            "skip-intro" => {
                if let Some((_, end)) = self.skip_target.clone() {
                    let _ = self.player.cmd(&["seek", &format!("{end}"), "absolute"]);
                    self.party_action(Action::Seek(end));
                } else {
                    self.show_osd("Nothing to skip here");
                }
            }
            "sleep-after-this" => {
                self.sleep_after_this = !self.sleep_after_this;
                self.show_osd(if self.sleep_after_this { "Will stop after this episode" } else { "Sleep timer off" });
            }
            "up-next-cancel" => self.up_next = None,
            "screenshot" | "screenshot-clean" => match self.player.screenshot(head == "screenshot") {
                Ok(()) => self.show_osd(format!("Screenshot saved to {}", self.paths.screenshots.display())),
                Err(e) => self.toast(ToastKind::Warn, &e),
            },
            "toggle-fullscreen" => {
                self.ui.fullscreen = !self.ui.fullscreen;
                self.ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(self.ui.fullscreen));
            }
            "escape" => {
                if self.ui.palette_open {
                    self.ui.palette_open = false;
                } else if self.ui.dialog != Dialog::None {
                    self.ui.dialog = Dialog::None;
                } else if self.ui.settings_open {
                    self.ui.settings_open = false;
                } else if self.ui.pip {
                    self.run("toggle-pip");
                } else if self.ui.fullscreen {
                    self.run("toggle-fullscreen");
                } else if self.ui.hide_all {
                    self.ui.hide_all = false;
                }
            }
            "toggle-ontop" => {
                self.ui.ontop = !self.ui.ontop;
                self.ctx.send_viewport_cmd(egui::ViewportCommand::WindowLevel(if self.ui.ontop { egui::WindowLevel::AlwaysOnTop } else { egui::WindowLevel::Normal }));
                self.show_osd(if self.ui.ontop { "Always on top" } else { "Normal window" });
            }
            "toggle-pip" => {
                self.ui.pip = !self.ui.pip;
                let c = &self.ctx;
                if self.ui.pip {
                    c.send_viewport_cmd(egui::ViewportCommand::WindowLevel(egui::WindowLevel::AlwaysOnTop));
                    c.send_viewport_cmd(egui::ViewportCommand::InnerSize(egui::vec2(480.0, 270.0)));
                    c.send_viewport_cmd(egui::ViewportCommand::Decorations(false));
                } else {
                    c.send_viewport_cmd(egui::ViewportCommand::WindowLevel(if self.ui.ontop { egui::WindowLevel::AlwaysOnTop } else { egui::WindowLevel::Normal }));
                    c.send_viewport_cmd(egui::ViewportCommand::Decorations(true));
                    c.send_viewport_cmd(egui::ViewportCommand::InnerSize(egui::vec2(1280.0, 760.0)));
                }
            }
            "stats" => {
                self.base.interface.stats_level = (self.base.interface.stats_level + 1) % 4;
                self.s.interface.stats_level = self.base.interface.stats_level;
                self.show_osd(["Overlay off", "Overlay: minimal", "Overlay: standard", "Overlay: detailed"][self.base.interface.stats_level as usize]);
            }
            "info" => self.ui.info_until = if self.ui.info_until > self.time { 0.0 } else { self.time + 3600.0 },
            "hide-all" => self.ui.hide_all = !self.ui.hide_all,
            "compare-hold" => {
                self.ui.compare_hold = !self.ui.compare_hold;
                self.refresh_plans(true);
                self.show_osd(if self.ui.compare_hold { "Compare: original" } else { "Compare: processed" });
            }
            "compare-split" => self.ui.split_view = !self.ui.split_view,
            "upscale" => {
                let id = arg(1);
                self.base.upscaling.preset = id.clone();
                if !self.series_key.is_empty() {
                    self.prefs.upscale_preset = id.clone();
                    if let Some(db) = &self.db {
                        db.set_series_prefs(&self.series_key, &self.series_title, &self.prefs);
                    }
                }
                self.save_settings();
                self.show_osd(format!("Upscaling: {}", enhance::upscale_preset(&id).name));
            }
            "framegen" => {
                let a = arg(1);
                if a == "toggle" {
                    self.base.framegen.enabled = !self.base.framegen.enabled;
                } else {
                    self.base.framegen.enabled = true;
                    self.base.framegen.tier = a.clone();
                }
                if self.base.framegen.enabled && !self.base.framegen.warning_seen {
                    self.ui.dialog = Dialog::FgWarning;
                }
                self.save_settings();
                let st = self.fg.as_ref().map(|f| f.status.clone()).unwrap_or_default();
                self.show_osd(if self.base.framegen.enabled { format!("Frame generation on · {st}") } else { "Frame generation off".into() });
            }
            "toggle-dock" => {
                let d = match arg(1).as_str() {
                    "party" => Dock::Party,
                    "subtitles" => Dock::Subtitles,
                    _ => Dock::Playlist,
                };
                self.ui.dock = if self.ui.dock == Some(d) { None } else { Some(d) };
                if d == Dock::Party {
                    self.pui.unread = 0;
                }
            }
            "palette" => {
                self.ui.palette_open = !self.ui.palette_open;
                self.ui.palette_query.clear();
                self.ui.palette_sel = 0;
            }
            "settings" => self.ui.settings_open = !self.ui.settings_open,
            "settings-modules" => {
                self.ui.settings_open = true;
                self.ui.settings_group = 11;
            }
            "settings-framegen" => {
                self.ui.settings_open = true;
                self.ui.settings_group = 4;
            }
            "history" => self.ui.dialog = Dialog::History,
            "logs" => self.ui.dialog = Dialog::Logs,
            "about" => self.ui.dialog = Dialog::About,
            "goto-time" => {
                self.ui.goto_input.clear();
                self.ui.goto_error.clear();
                self.ui.dialog = Dialog::GotoTime;
            }
            "open-url" => self.ui.dialog = Dialog::OpenUrl,
            "open-clipboard" => {
                if let Ok(mut cb) = arboard::Clipboard::new() {
                    if let Ok(t) = cb.get_text() {
                        let t = t.trim().to_string();
                        if t.contains("://") || t.starts_with("xen1-") {
                            self.open_url(&t);
                        } else if Path::new(&t).exists() {
                            self.open_paths(vec![PathBuf::from(t)], true);
                        } else {
                            self.toast(ToastKind::Info, "The clipboard doesn't contain a link or a file path.");
                        }
                    }
                }
            }
            "open" => {
                let p = words[1..].join(" ");
                self.open_paths(vec![PathBuf::from(p)], true);
            }
            "reveal" => crate::util::reveal(Path::new(&words[1..].join(" "))),
            "open-file" => {
                let mut d = rfd::FileDialog::new().add_filter("Media", &[series::VIDEO_EXTS, series::AUDIO_EXTS].concat()).add_filter("Playlists", &["m3u", "m3u8"]).add_filter("All files", &["*"]);
                if !self.base.general.last_folder.is_empty() {
                    d = d.set_directory(&self.base.general.last_folder);
                }
                if let Some(files) = d.pick_files() {
                    self.open_paths(files, true);
                }
            }
            "open-folder" => {
                if let Some(dir) = rfd::FileDialog::new().pick_folder() {
                    self.open_paths(vec![dir], true);
                }
            }
            "open-subtitle" => {
                let mut d = rfd::FileDialog::new().add_filter("Subtitles", series::SUB_EXTS);
                if let Some(p) = self.current_path().and_then(|p| Path::new(&p).parent().map(Path::to_path_buf)) {
                    d = d.set_directory(p);
                }
                if let Some(f) = d.pick_file() {
                    let _ = self.player.cmd(&["sub-add", &f.to_string_lossy(), "select"]);
                }
            }
            "save-playlist" => {
                if let Some(f) = rfd::FileDialog::new().add_filter("M3U playlist", &["m3u8"]).set_file_name("playlist.m3u8").save_file() {
                    let body = std::iter::once("#EXTM3U".to_string()).chain(self.playlist.iter().filter(|p| p.gap.is_none()).flat_map(|p| [format!("#EXTINF:-1,{}", p.title), p.path.clone()])).collect::<Vec<_>>().join("\n");
                    match std::fs::write(&f, body) {
                        Ok(()) => self.toast(ToastKind::Info, "Playlist saved"),
                        Err(e) => self.toast(ToastKind::Bad, &e.to_string()),
                    }
                }
            }
            "load-playlist" => {
                if let Some(f) = rfd::FileDialog::new().add_filter("Playlists", &["m3u", "m3u8"]).pick_file() {
                    self.open_paths(vec![f], true);
                }
            }
            "copy-time" => {
                let t = fmt_time(self.player.st.time);
                if let Ok(mut cb) = arboard::Clipboard::new() {
                    let _ = cb.set_text(t.clone());
                }
                self.show_osd(format!("Copied {t}"));
            }
            "copy-path" => {
                if let (Some(p), Ok(mut cb)) = (self.current_path(), arboard::Clipboard::new()) {
                    let _ = cb.set_text(p);
                    self.show_osd("Path copied");
                }
            }
            "show-in-folder" => {
                if let Some(p) = self.current_path() {
                    crate::util::reveal(Path::new(&p));
                }
            }
            "sync-mode" => {
                self.prepare_sync();
                self.ui.dialog = Dialog::Sync;
            }
            "subtitle-tools" => self.ui.dialog = Dialog::SubTools,
            "subtitle-search" => {
                let q = self.current.and_then(|c| self.playlist.get(c)).map(|i| i.title.clone()).unwrap_or_default();
                let hash = self.current_path().and_then(|p| crate::hash::opensubtitles_hash(Path::new(&p)).ok()).unwrap_or_default();
                let url = format!("https://www.opensubtitles.org/en/search2/moviename-{}/sublanguageid-all/moviebytesize-/moviehash-{hash}", q.replace(' ', "+"));
                crate::util::open_external(&url);
                self.toast(ToastKind::Info, "Opened the subtitle search in your browser. Drop the downloaded file onto Xen to load it.");
            }
            "offline-interpolate" | "offline-upscale" => self.ui.dialog = Dialog::Offline,
            "party-start" => self.ui.dialog = Dialog::StartParty,
            "party-join" => self.ui.dialog = Dialog::JoinParty,
            "party-copy-invite" => {
                if self.pui.code.is_empty() {
                    self.toast(ToastKind::Info, "Start a party first.");
                } else if let Ok(mut cb) = arboard::Clipboard::new() {
                    let _ = cb.set_text(self.pui.code.clone());
                    self.show_osd("Invite code copied");
                }
            }
            "party-leave" => {
                if let Some(p) = self.party.take() {
                    p.end();
                    if let (Some(db), true) = (&self.db, p.is_host) {
                        let _ = db;
                    }
                }
                self.pui = PartyUi { base_speed: 1.0, ..Default::default() };
                let _ = self.player.set("stop-screensaver", if self.base.playback.prevent_sleep { "yes" } else { "no" });
            }
            "check-updates" => self.maybe_check_updates(true),
            "update-dialog" => self.ui.dialog = Dialog::Update,
            "update-restart" => {
                self.restart_after_update = true;
                self.quit_requested = true;
            }
            "rollback" => match updater::spawn_rollback(&self.paths.updates) {
                Ok(()) => self.quit_requested = true,
                Err(e) => self.toast(ToastKind::Warn, &e),
            },
            "profile" => self.apply_profile_named(&words[1..].join(" ")),
            "quit" => self.quit_requested = true,
            _ => {
                // Anything else goes straight to mpv, like mpv's own input.conf.
                if let Err(e) = self.player.cmd_str(line) {
                    self.toast(ToastKind::Warn, &format!("Unknown command '{line}': {e}"));
                }
            }
        }
    }

    pub fn prepare_sync(&mut self) {
        let ext_sub = self.player.st.tracks.iter().find(|t| t.kind == "sub" && t.selected).and_then(|t| t.external_filename.clone());
        let path = ext_sub.map(PathBuf::from).or_else(|| self.current_path().and_then(|p| crate::subs::find_external(Path::new(&p)).into_iter().next().map(|x| x.0)));
        self.sync = SyncUi { fps_from: 25.0, fps_to: 23.976, ..Default::default() };
        match path {
            Some(p) => match crate::subs::read(&p, None) {
                Ok(f) => {
                    self.sync.original = Some(f.clone());
                    self.sync.file = Some(f);
                    self.sync.sub_path = Some(p);
                }
                Err(e) => self.sync.error = e,
            },
            None => self.sync.error = "Two-point sync works on external subtitle files (SRT, ASS, VTT). Load one first: drop it on the window or use Subtitles › Load.".into(),
        }
    }
}

fn read_m3u(p: &Path) -> Vec<String> {
    let base = p.parent().map(Path::to_path_buf).unwrap_or_default();
    let text = std::fs::read(p).map(|b| crate::subs::decode(&b, None).0).unwrap_or_default();
    text.lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .map(|l| if l.contains("://") || Path::new(l).is_absolute() { l.to_string() } else { base.join(l).display().to_string() })
        .collect()
}

fn egui_extras_install(_ctx: &egui::Context) {}
