//! Drawing. `App` holds state; these functions lay it out each frame.

pub mod dialogs;
pub mod dock;
pub mod icons;
pub mod settings;
pub mod stage;
pub mod theme;
pub mod widgets;

use crate::app::{App, Dialog, Dock};
use crate::commands;
use egui::{vec2, Align, Color32, Layout, RichText, Stroke};
use icons::Icon;

impl eframe::App for App {
    fn ui(&mut self, root: &mut egui::Ui, frame: &mut eframe::Frame) {
        let ctx = root.ctx().clone();
        let dt = ctx.input(|i| i.unstable_dt);
        self.player.report_swap();
        self.tick(dt);
        self.handle_input(&ctx);
        let p = self.palette();

        let video_mode = self.has_media() || self.player.st.loaded;
        let idle = self.time - self.ui.last_activity > self.s.interface.hide_delay_ms as f64 / 1000.0
            && !self.player.st.paused
            && video_mode
            && !ctx.is_pointer_over_egui();
        let chrome_hidden = self.ui.hide_all || self.ui.pip || (self.ui.fullscreen && idle);

        if !chrome_hidden {
            egui::Panel::top("titlebar").exact_size(40.0).frame(egui::Frame::new().fill(p.bg).inner_margin(egui::Margin::symmetric(10, 4)).stroke(Stroke::new(1.0, p.border))).show(root, |ui| {
                self.title_bar(ui, &p);
            });
        }
        if let Some(d) = self.ui.dock.filter(|_| !self.ui.pip && !self.ui.hide_all) {
            egui::Panel::right("dock").resizable(true).default_size(340.0).size_range(280.0..=520.0).frame(egui::Frame::new().fill(p.surface).inner_margin(12).stroke(Stroke::new(1.0, p.border))).show(root, |ui| {
                dock::show(self, ui, &p, d);
            });
        }
        egui::CentralPanel::default().frame(egui::Frame::new().fill(if video_mode { Color32::BLACK } else { p.bg })).show(root, |ui| {
            if video_mode {
                stage::show(self, ui, frame, &p, chrome_hidden, idle);
            } else {
                stage::home(self, ui, &p);
            }
        });

        dialogs::show(self, &ctx, &p);
        settings::show(self, &ctx, &p);
        dialogs::palette(self, &ctx, &p);
        stage::toasts(self, &ctx, &p);

        // Keep repainting while video plays (mpv also wakes us on new frames); idle when paused.
        if video_mode && !self.player.st.paused {
            ctx.request_repaint();
        } else if !self.toasts.is_empty() || self.osd.is_some() || self.up_next.is_some() || !self.jobs.is_empty() || self.upd.downloading || !self.pui.reactions.is_empty() {
            ctx.request_repaint_after(std::time::Duration::from_millis(100));
        } else {
            ctx.request_repaint_after(std::time::Duration::from_millis(500));
        }
        if ctx.input(|i| i.viewport().close_requested()) {
            self.on_exit();
        }
        if self.quit_requested {
            self.quit_requested = false;
            ctx.send_viewport_cmd(egui::ViewportCommand::Close);
        }
    }

    fn on_exit(&mut self, gl: Option<&glow::Context>) {
        self.player.destroy_gl(gl);
    }

    fn clear_color(&self, _v: &egui::Visuals) -> [f32; 4] {
        [0.0, 0.0, 0.0, 1.0]
    }

    fn persist_egui_memory(&self) -> bool {
        false
    }
}

impl App {
    fn title_bar(&mut self, ui: &mut egui::Ui, p: &theme::Palette) {
        ui.horizontal_centered(|ui| {
            let (r, _) = ui.allocate_exact_size(vec2(22.0, 22.0), egui::Sense::hover());
            icons::paint(ui.painter(), r, Icon::Play, p.accent);
            ui.painter().line_segment([r.left_bottom() + vec2(2.0, -2.0), r.right_bottom() + vec2(-2.0, -2.0)], Stroke::new(2.0, p.people));
            let narrow = ui.available_width() < 760.0;
            if !narrow {
                ui.scope(|ui| {
                    let w = &mut ui.visuals_mut().widgets;
                    for s in [&mut w.inactive, &mut w.noninteractive] {
                        s.bg_stroke = Stroke::NONE;
                        s.weak_bg_fill = Color32::TRANSPARENT;
                        s.bg_fill = Color32::TRANSPARENT;
                    }
                    w.hovered.bg_stroke = Stroke::NONE;
                    w.open.bg_stroke = Stroke::NONE;
                    ui.spacing_mut().button_padding = egui::vec2(10.0, 6.0);
                    self.menus(ui);
                });
            }
            let title = self
                .current
                .and_then(|c| self.playlist.get(c))
                .map(|i| if self.series_title.is_empty() { i.title.clone() } else { format!("{} · {}", self.series_title, if i.label.is_empty() { &i.title } else { &i.label }) })
                .unwrap_or_else(|| "Xen".into());
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if icons::button(ui, Icon::Gear, "Settings (Ctrl+,)", self.ui.settings_open, p.accent).clicked() {
                    self.run("settings");
                }
                if icons::button(ui, Icon::Command, "Command palette (Ctrl+Shift+P)", self.ui.palette_open, p.accent).clicked() {
                    self.run("palette");
                }
                if self.upd.found.is_some() && icons::button(ui, Icon::Down, "Update available", true, p.accent).clicked() {
                    self.ui.dialog = Dialog::Update;
                }
                if let Some(prof) = &self.profile {
                    widgets::chip(ui, p, &format!("Profile: {prof}"), p.muted);
                }
                ui.add_space(8.0);
                ui.with_layout(Layout::centered_and_justified(egui::Direction::LeftToRight), |ui| {
                    ui.label(RichText::new(title).family(theme::bold()).color(p.text));
                });
            });
        });
    }

    fn menus(&mut self, ui: &mut egui::Ui) {
        let mut run: Option<String> = None;
        let km = self.keymap.clone();
        let item = |ui: &mut egui::Ui, cmd: &str, label: &str, run: &mut Option<String>| {
            let sc = commands::shortcut_for(&km, cmd).unwrap_or_default();
            if ui.add(egui::Button::new(label).shortcut_text(sc)).clicked() {
                *run = Some(cmd.to_string());
                ui.close();
            }
        };
        ui.menu_button("File", |ui| {
            for (c, l) in [("open-file", "Open file…"), ("open-folder", "Open folder…"), ("open-url", "Open link…"), ("open-clipboard", "Open from clipboard"), ("load-playlist", "Load playlist…"), ("save-playlist", "Save playlist…"), ("history", "History"), ("show-in-folder", "Show in folder"), ("quit", "Quit")] {
                item(ui, c, l, &mut run);
            }
            let recent = self.db.as_ref().map(|d| d.recent(8, "")).unwrap_or_default();
            if !recent.is_empty() {
                ui.separator();
                ui.label(RichText::new("Recent").small());
                for r in recent {
                    if ui.button(&r.title).clicked() {
                        run = Some(format!("open {}", r.path));
                        ui.close();
                    }
                }
            }
        });
        ui.menu_button("Playback", |ui| {
            for (c, l) in [("toggle-pause", "Play / pause"), ("stop", "Stop"), ("playlist-next", "Next"), ("playlist-prev", "Previous"), ("goto-time", "Go to time…"), ("ab-loop", "A-B loop"), ("frame-step", "Next frame"), ("frame-back-step", "Previous frame"), ("set speed 1", "Normal speed"), ("skip-intro", "Skip intro"), ("sleep-after-this", "Stop after this episode")] {
                item(ui, c, l, &mut run);
            }
        });
        ui.menu_button("Subtitles", |ui| {
            for (c, l) in [("open-subtitle", "Load subtitle file…"), ("cycle sub", "Next track"), ("cycle secondary-sid", "Second track"), ("cycle sub-visibility", "Show / hide"), ("sync-mode", "Two-point sync…"), ("subtitle-search", "Search online…"), ("subtitle-tools", "Convert, embed, generate…"), ("toggle-dock subtitles", "Subtitle panel")] {
                item(ui, c, l, &mut run);
            }
        });
        ui.menu_button("Video", |ui| {
            for (c, l) in [("toggle-fullscreen", "Full screen"), ("toggle-pip", "Picture in picture"), ("toggle-ontop", "Always on top"), ("screenshot", "Screenshot"), ("stats", "FPS overlay"), ("info", "Video info"), ("compare-hold", "Compare original"), ("compare-split", "Split-screen compare"), ("framegen toggle", "Frame generation on/off"), ("offline-interpolate", "Offline: smooth or upscale a copy…")] {
                item(ui, c, l, &mut run);
            }
            ui.menu_button("Upscaling", |ui| {
                for pr in crate::enhance::UPSCALE_PRESETS {
                    if ui.selectable_label(self.s.upscaling.preset == pr.id, pr.name).clicked() {
                        run = Some(format!("upscale {}", pr.id));
                        ui.close();
                    }
                }
            });
            ui.menu_button("Profiles", |ui| {
                for pr in self.base.profiles.clone() {
                    if ui.selectable_label(self.profile.as_deref() == Some(&pr.name), &pr.name).clicked() {
                        run = Some(format!("profile {}", pr.name));
                        ui.close();
                    }
                }
            });
        });
        ui.menu_button("Xen", |ui| {
            for (c, l) in [("party-start", "Start a party…"), ("party-join", "Join a party…"), ("party-copy-invite", "Copy invite"), ("toggle-dock party", "Party panel"), ("party-leave", "Leave or end party")] {
                item(ui, c, l, &mut run);
            }
        });
        ui.menu_button("Help", |ui| {
            for (c, l) in [("palette", "Command palette"), ("check-updates", "Check for updates"), ("logs", "Logs"), ("about", "About Xen")] {
                item(ui, c, l, &mut run);
            }
            if crate::updater::rollback_available(&self.paths.updates) {
                item(ui, "rollback", "Roll back to the previous version", &mut run);
            }
        });
        if let Some(c) = run {
            self.run(&c);
        }
    }

    fn handle_input(&mut self, ctx: &egui::Context) {
        // Drag and drop files, folders, subtitle files.
        let dropped: Vec<std::path::PathBuf> = ctx.input(|i| i.raw.dropped_files.iter().map(|f| f.path().to_path_buf()).filter(|p| !p.as_os_str().is_empty()).collect());
        if !dropped.is_empty() {
            let subs_only = dropped.iter().all(|d| crate::series::has_ext(d, crate::series::SUB_EXTS));
            let append = ctx.input(|i| i.modifiers.shift);
            self.open_paths(dropped, !append && !subs_only);
        }
        if ctx.input(|i| i.pointer.delta() != egui::Vec2::ZERO || !i.events.is_empty()) {
            self.ui.last_activity = self.time;
        }
        if let Some(action) = self.ui.key_capture.clone() {
            // Capturing a key for rebinding (Settings › Controls).
            let key = ctx.input(|i| {
                i.events.iter().find_map(|e| match e {
                    egui::Event::Key { key, pressed: true, modifiers, .. } => Some(commands::key_name(*key, *modifiers)),
                    _ => None,
                })
            });
            if let Some(k) = key {
                if k != "Escape" {
                    self.base.keys.insert(k, action);
                    self.save_settings();
                }
                self.ui.key_capture = None;
            }
            return;
        }
        if ctx.egui_wants_keyboard_input() {
            // Text field focused: only Escape and palette shortcut pass through.
            let esc = ctx.input(|i| i.key_pressed(egui::Key::Escape));
            if esc {
                self.run("escape");
            }
            return;
        }
        let presses: Vec<String> = ctx.input(|i| {
            i.events
                .iter()
                .filter_map(|e| match e {
                    egui::Event::Key { key, pressed: true, modifiers, .. } => Some(commands::key_name(*key, *modifiers)),
                    _ => None,
                })
                .collect()
        });
        let held_b = ctx.input(|i| i.key_down(egui::Key::B));
        if self.ui.compare_hold && !held_b && self.keymap.iter().any(|(k, c)| k == "B" && c == "compare-hold") {
            self.run("compare-hold");
        }
        for k in presses {
            if let Some((_, cmd)) = self.keymap.iter().find(|(mk, _)| mk.eq_ignore_ascii_case(&k)).cloned() {
                if cmd == "compare-hold" && self.ui.compare_hold {
                    continue; // already held
                }
                self.run(&cmd);
            }
        }
        // Media keys arrive as regular key events on most platforms via the window.
    }
}

pub fn dock_label(d: Dock) -> &'static str {
    match d {
        Dock::Playlist => "Playlist",
        Dock::Party => "Party",
        Dock::Subtitles => "Subtitles",
    }
}
