//! Home screen, video stage, the floating control island and on-video overlays.

use super::icons::{self, Icon};
use super::theme::{self, Palette, OVER_VIDEO, OVER_VIDEO_TEXT};
use super::widgets;
use crate::app::{App, Dialog, ToastKind};
use crate::util::fmt_time;
use egui::{pos2, vec2, Align, Align2, Color32, FontId, Layout, Rect, RichText, Sense, Stroke};

pub fn home(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    egui::ScrollArea::vertical().auto_shrink([false; 2]).show(ui, |ui| {
        let w = ui.available_width().min(1100.0);
        let pad = ((ui.available_width() - w) / 2.0).max(16.0);
        ui.add_space(48.0);
        ui.horizontal(|ui| {
            ui.add_space(pad);
            ui.vertical(|ui| {
                ui.set_max_width(w);
                if let Some(e) = app.player.error.clone() {
                    egui::Frame::new().fill(p.bad.linear_multiply(0.12)).stroke(Stroke::new(1.0, p.bad)).corner_radius(12).inner_margin(14).show(ui, |ui| {
                        ui.horizontal(|ui| {
                            let (r, _) = ui.allocate_exact_size(vec2(20.0, 20.0), Sense::hover());
                            icons::paint(ui.painter(), r, Icon::Warning, p.bad);
                            ui.label(RichText::new(e).color(p.text));
                        });
                    });
                    ui.add_space(16.0);
                }
                ui.label(RichText::new("Drop a video,\na folder or a link.").family(theme::display()).size(if w > 700.0 { 64.0 } else { 44.0 }).color(p.text));
                ui.add_space(8.0);
                ui.label(RichText::new("Xen finds the rest of the series, remembers your place, and keeps everyone in a watch party in sync.").size(16.0).color(p.muted));
                ui.add_space(20.0);
                ui.horizontal_wrapped(|ui| {
                    if widgets::primary(ui, p, "  Open file   Ctrl O  ").clicked() {
                        app.run("open-file");
                    }
                    if widgets::ghost(ui, p, "  Open link   Ctrl L  ").clicked() {
                        app.run("open-url");
                    }
                    if widgets::ghost(ui, p, "  Join a party  ").clicked() {
                        app.run("party-join");
                    }
                });
                ui.add_space(32.0);
                let cont = app.db.as_ref().map(|d| d.continue_watching(4)).unwrap_or_default();
                if !cont.is_empty() {
                    ui.horizontal(|ui| {
                        ui.label(RichText::new("Continue watching").family(theme::bold()).size(17.0));
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            if ui.button("History").clicked() {
                                app.ui.dialog = Dialog::History;
                            }
                        });
                    });
                    ui.add_space(8.0);
                    let cols = if w > 800.0 { 4 } else { 2 };
                    egui::Grid::new("continue").num_columns(cols).spacing(vec2(14.0, 14.0)).show(ui, |ui| {
                        for (i, e) in cont.iter().enumerate() {
                            let card_w = (w - 14.0 * (cols as f32 - 1.0)) / cols as f32;
                            let (rect, resp) = ui.allocate_exact_size(vec2(card_w, 120.0), Sense::click());
                            let hover = resp.hovered();
                            ui.painter().rect(rect, 12.0, if hover { p.raised } else { p.surface }, Stroke::new(1.0, if hover { p.accent } else { p.border }), egui::StrokeKind::Inside);
                            let title_pos = rect.left_top() + vec2(14.0, 14.0);
                            ui.painter().text(title_pos, Align2::LEFT_TOP, &e.title, FontId::new(15.0, theme::bold()), p.text);
                            let sub = if e.label.is_empty() { format!("{} left", fmt_time(e.duration - e.position)) } else { format!("{} · {} left", e.label, fmt_time(e.duration - e.position)) };
                            ui.painter().text(title_pos + vec2(0.0, 22.0), Align2::LEFT_TOP, sub, FontId::new(12.5, egui::FontFamily::Proportional), p.muted);
                            let bar = Rect::from_min_size(rect.left_bottom() + vec2(14.0, -20.0), vec2(card_w - 28.0, 4.0));
                            ui.painter().rect_filled(bar, 2.0, p.border);
                            ui.painter().rect_filled(Rect::from_min_size(bar.min, vec2(bar.width() * e.progress(), 4.0)), 2.0, p.accent);
                            if resp.clicked() {
                                app.open_paths(vec![std::path::PathBuf::from(&e.path)], true);
                            }
                            if (i + 1) % cols == 0 {
                                ui.end_row();
                            }
                        }
                    });
                    ui.add_space(28.0);
                }
                let recent = app.db.as_ref().map(|d| d.recent(12, "")).unwrap_or_default();
                if !recent.is_empty() {
                    ui.label(RichText::new("Recent files").family(theme::bold()).size(17.0));
                    ui.add_space(6.0);
                    for r in recent {
                        let missing = !r.is_stream && !std::path::Path::new(&r.path).exists();
                        let resp = ui.add(egui::Button::new("").frame(false).min_size(vec2(w, 52.0)));
                        let rect = resp.rect;
                        if resp.hovered() {
                            ui.painter().rect_filled(rect, 8.0, p.raised);
                        }
                        let name = std::path::Path::new(&r.path).file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or(r.path.clone());
                        let tc = if missing { p.muted } else { p.text };
                        ui.painter().text(rect.left_top() + vec2(10.0, 8.0), Align2::LEFT_TOP, &name, FontId::new(14.0, theme::bold()), tc);
                        let mut dir = std::path::Path::new(&r.path).parent().map(|d| d.display().to_string()).unwrap_or_default();
                        let max_chars = ((w - 220.0) / 8.0).max(20.0) as usize;
                        if dir.chars().count() > max_chars {
                            let tail: String = dir.chars().rev().take(max_chars - 1).collect::<Vec<_>>().into_iter().rev().collect();
                            dir = format!("…{tail}");
                        }
                        ui.painter().text(rect.left_top() + vec2(10.0, 28.0), Align2::LEFT_TOP, if r.is_stream { "Stream".to_string() } else { dir }, FontId::new(12.0, egui::FontFamily::Monospace), p.muted);
                        let right = if missing {
                            "Drive missing".to_string()
                        } else if r.watched {
                            "Watched".into()
                        } else if r.duration > 0.0 {
                            format!("{} / {}", fmt_time(r.position), fmt_time(r.duration))
                        } else {
                            String::new()
                        };
                        ui.painter().text(rect.right_center() - vec2(10.0, 0.0), Align2::RIGHT_CENTER, right, FontId::new(12.5, egui::FontFamily::Proportional), if missing { p.warn } else { p.muted });
                        if resp.clicked() && !missing {
                            app.open_paths(vec![std::path::PathBuf::from(&r.path)], true);
                        }
                    }
                }
                ui.add_space(40.0);
            });
        });
    });
}

pub fn show(app: &mut App, ui: &mut egui::Ui, frame: &mut eframe::Frame, p: &Palette, chrome_hidden: bool, idle: bool) {
    let rect = ui.max_rect();
    let ppp = ui.ctx().pixels_per_point();
    let resp = ui.interact(rect, ui.id().with("stage"), Sense::click_and_drag());
    // Video
    if let Some(gl) = frame.gl().cloned() {
        if let Some(tex) = app.player.render(&gl, frame, (rect.width() * ppp) as i32, (rect.height() * ppp) as i32, false) {
            ui.painter().image(tex, rect, Rect::from_min_max(pos2(0.0, 0.0), pos2(1.0, 1.0)), Color32::WHITE);
        }
    }
    if app.player.st.audio_only {
        // Audio-only: cover art comes from mpv if present; otherwise a calm visual.
        let t = app.time as f32;
        for i in 0..3 {
            let pts: Vec<egui::Pos2> = (0..=64)
                .map(|x| {
                    let fx = x as f32 / 64.0;
                    pos2(rect.left() + fx * rect.width(), rect.center().y + (fx * 9.0 + t * (0.6 + i as f32 * 0.2)).sin() * 28.0 * (1.0 - (fx - 0.5).abs()))
                })
                .collect();
            ui.painter().add(egui::Shape::line(pts, Stroke::new(1.5, p.accent.gamma_multiply(0.5 + i as f32 * 0.2))));
        }
    }
    if app.ui.split_view && !app.ui.compare_hold {
        let x = rect.center().x;
        ui.painter().line_segment([pos2(x, rect.top()), pos2(x, rect.bottom())], Stroke::new(2.0, OVER_VIDEO_TEXT));
        ui.painter().text(pos2(x - 8.0, rect.top() + 12.0), Align2::RIGHT_TOP, "Processed", FontId::new(12.0, egui::FontFamily::Monospace), OVER_VIDEO_TEXT);
        ui.painter().text(pos2(x + 8.0, rect.top() + 12.0), Align2::LEFT_TOP, "Hold B for original", FontId::new(12.0, egui::FontFamily::Monospace), OVER_VIDEO_TEXT);
    }
    // Mouse on video: click pauses, double-click fullscreen, wheel volume or seek, drag moves the window.
    if resp.double_clicked() {
        app.run("toggle-pause");
        app.run("toggle-fullscreen");
    } else if resp.clicked() && app.base.playback.single_click_pause {
        app.run("toggle-pause");
    }
    if resp.drag_started() && !app.ui.fullscreen {
        ui.ctx().send_viewport_cmd(egui::ViewportCommand::StartDrag);
    }
    if resp.hovered() {
        let scroll = ui.input(|i| i.smooth_scroll_delta.y);
        if scroll.abs() > 0.5 {
            let fine = ui.input(|i| i.modifiers.shift);
            if app.base.playback.wheel == "seek" {
                app.run(&format!("seek {}", if scroll > 0.0 { if fine { 1 } else { 5 } } else if fine { -1 } else { -5 }));
            } else {
                app.run(&format!("add volume {}", if scroll > 0.0 { if fine { 1 } else { 5 } } else if fine { -1 } else { -5 }));
            }
        }
    }
    if resp.secondary_clicked() {
        app.run("palette");
    }
    if idle && app.ui.fullscreen {
        ui.ctx().set_cursor_icon(egui::CursorIcon::None);
    }
    if app.ui.hide_all {
        return;
    }
    let covered = app.ui.settings_open || app.ui.palette_open || app.ui.dialog != Dialog::None;
    overlays(app, ui, rect, p, chrome_hidden || idle || covered);
    if !covered && (!(chrome_hidden || idle) || app.player.st.paused) {
        island(app, ui, rect, p);
    }
}

fn overlays(app: &mut App, ui: &mut egui::Ui, rect: Rect, p: &Palette, quiet: bool) {
    let painter = ui.painter();
    // Title (top left), fades with the island.
    if !quiet {
        if let Some(item) = app.current.and_then(|c| app.playlist.get(c)) {
            let shadow = Color32::from_black_alpha(160);
            let t = if app.series_title.is_empty() { item.title.clone() } else { app.series_title.clone() };
            painter.text(rect.left_top() + vec2(25.0, 21.0), Align2::LEFT_TOP, &t, FontId::new(22.0, theme::display()), shadow);
            painter.text(rect.left_top() + vec2(24.0, 20.0), Align2::LEFT_TOP, &t, FontId::new(22.0, theme::display()), OVER_VIDEO_TEXT);
            if !app.series_title.is_empty() {
                let chapter = app.player.st.chapters.get(app.player.st.chapter.max(0) as usize).and_then(|c| c.title.clone()).map(|c| format!(" · {c}")).unwrap_or_default();
                painter.text(rect.left_top() + vec2(24.0, 48.0), Align2::LEFT_TOP, format!("{}{chapter}", item.label), FontId::new(13.5, egui::FontFamily::Proportional), OVER_VIDEO_TEXT);
            }
        }
    }
    // Buffering
    if app.player.st.buffering {
        let c = rect.center();
        let a = app.time as f32 * 4.0;
        painter.add(egui::Shape::line((0..24).map(|i| { let t = a + i as f32 * 0.2; c + vec2(t.cos(), t.sin()) * 22.0 }).collect(), Stroke::new(3.0, p.accent)));
        painter.text(c + vec2(0.0, 40.0), Align2::CENTER_TOP, format!("Buffering {}%", app.player.st.cache_percent), FontId::new(13.0, egui::FontFamily::Monospace), OVER_VIDEO_TEXT);
    }
    // OSD
    if let Some((text, _)) = &app.osd {
        let galley = painter.layout_no_wrap(text.clone(), FontId::new(15.0, theme::bold()), OVER_VIDEO_TEXT);
        let r = Rect::from_center_size(rect.center_top() + vec2(0.0, 70.0), galley.size() + vec2(28.0, 16.0));
        painter.rect_filled(r, 10.0, OVER_VIDEO);
        painter.galley(r.min + vec2(14.0, 8.0), galley, OVER_VIDEO_TEXT);
    }
    // Waiting for everyone (party)
    if !app.pui.waiting.is_empty() {
        let text = format!("Waiting for {}…", app.pui.waiting.join(", "));
        let galley = painter.layout_no_wrap(text, FontId::new(17.0, theme::bold()), OVER_VIDEO_TEXT);
        let r = Rect::from_center_size(rect.center(), galley.size() + vec2(36.0, 24.0));
        painter.rect(r, 14.0, OVER_VIDEO, Stroke::new(1.0, p.people), egui::StrokeKind::Inside);
        painter.galley(r.min + vec2(18.0, 12.0), galley, OVER_VIDEO_TEXT);
    }
    // Reactions rise like bubbles (M5).
    for (from, emoji, t0, x) in &app.pui.reactions {
        let age = (app.time - t0) as f32;
        let y = rect.bottom() - 140.0 - age * 90.0;
        let alpha = (1.0 - age / 3.2).clamp(0.0, 1.0);
        let pos = pos2(rect.left() + rect.width() * x, y);
        painter.text(pos, Align2::CENTER_CENTER, emoji, FontId::new(34.0, egui::FontFamily::Proportional), Color32::WHITE.gamma_multiply(alpha));
        painter.text(pos + vec2(0.0, 26.0), Align2::CENTER_TOP, from, FontId::new(11.0, theme::bold()), p.people.gamma_multiply(alpha));
    }
    // Stats overlay (SPEC §9.4)
    let level = app.s.interface.stats_level;
    if level > 0 {
        stats_overlay(app, ui, rect, p, level);
    }
    if app.ui.info_until > app.time {
        info_panel(app, ui, rect, p);
    }
    // Skip opening/credits (M3) and Up next (M4) live in Areas so they're clickable.
    let covered = app.ui.settings_open || app.ui.palette_open || app.ui.dialog != Dialog::None;
    if let Some((label, end)) = app.skip_target.clone().filter(|_| !covered) {
        if label == "auto" {
            app.run(&format!("seek-absolute {end}"));
        } else {
            egui::Area::new(egui::Id::new("skip")).fixed_pos(rect.right_bottom() - vec2(200.0, 150.0)).show(ui.ctx(), |ui| {
                if ui.add(egui::Button::new(RichText::new(format!("  {label}  ")).color(p.on_accent).family(theme::bold())).fill(p.accent).corner_radius(10).min_size(vec2(170.0, 40.0))).clicked() {
                    app.run("skip-intro");
                }
            });
        }
    }
    if let Some(until) = app.up_next.filter(|_| !covered) {
        let left = (until - app.time).max(0.0);
        let next = app.current.and_then(|c| app.playlist.iter().skip(c + 1).find(|i| i.gap.is_none())).map(|i| i.title.clone()).unwrap_or_default();
        egui::Area::new(egui::Id::new("upnext")).fixed_pos(rect.right_bottom() - vec2(360.0, 210.0)).show(ui.ctx(), |ui| {
            egui::Frame::new().fill(OVER_VIDEO).corner_radius(16).inner_margin(16).stroke(Stroke::new(1.0, p.border_strong)).show(ui, |ui| {
                ui.set_width(310.0);
                ui.label(RichText::new(format!("Up next in {}", left.ceil())).color(p.accent).monospace());
                ui.label(RichText::new(next).family(theme::bold()).size(16.0).color(OVER_VIDEO_TEXT));
                let (r, _) = ui.allocate_exact_size(vec2(310.0, 4.0), Sense::hover());
                ui.painter().rect_filled(r, 2.0, p.border);
                let f = (1.0 - left / app.base.playback.up_next_seconds.max(1) as f64) as f32;
                ui.painter().rect_filled(Rect::from_min_size(r.min, vec2(r.width() * f, 4.0)), 2.0, p.accent);
                ui.horizontal(|ui| {
                    if widgets::primary(ui, p, "Play now").clicked() {
                        app.up_next = None;
                        app.next(1);
                    }
                    if widgets::ghost(ui, p, "Cancel").clicked() {
                        app.up_next = None;
                    }
                });
            });
        });
    }
    // Resume offer: handled as a toast with "Start over".
    let _ = ToastKind::Info;
}

fn stats_overlay(app: &App, ui: &mut egui::Ui, rect: Rect, p: &Palette, level: u8) {
    let s = &app.player.stats;
    let st = &app.player.st;
    let fg = app.fg.as_ref();
    let fg_on = fg.map(|f| f.tier != crate::enhance::Tier::Off).unwrap_or(false);
    let src = if s.source_fps > 0.0 { s.source_fps } else { st.fps };
    let out = if fg_on && fg.map(|f| f.interpolation).unwrap_or(false) { app.display_fps.max(s.output_fps) } else { s.output_fps.max(src) };
    let mult = if src > 0.0 { out / src } else { 1.0 };
    let badge = if !fg_on { if app.s.framegen.enabled { "FG PAUSED" } else { "FG OFF" } } else { "FG ON" };
    let mut lines: Vec<(String, Color32)> = vec![];
    let drops_rate = s.total_drops();
    let col = if drops_rate > 0 && s.frame_times.iter().rev().take(30).any(|t| *t > 1000.0 / src.max(1.0) as f32 * 1.6) { p.bad } else if (out - app.display_fps).abs() < 2.0 || !fg_on { p.ok } else { p.warn };
    lines.push((format!("{src:.3} fps → {out:.1} fps ({mult:.2}×, {badge})"), col));
    if level >= 2 {
        let (avg, p99, worst) = s.frame_time_summary();
        lines.push((format!("Frame time {avg:.1} ms · 1% low {p99:.1} · worst {worst:.1}"), p.text));
        lines.push((format!("Dropped: decoder {} · renderer {} · vsync {} · delayed {}", s.drops_decoder, s.drops_vo, s.mistimed, s.delayed), if drops_rate > 0 { p.warn } else { p.text }));
        lines.push((format!("Decoder {} · {}", if st.hwdec.is_empty() || st.hwdec == "no" { "software (CPU)".into() } else { st.hwdec.clone() }, st.codec), p.text));
        lines.push((format!("Upscaler {}", app.up.summary), p.text));
    }
    if level >= 3 {
        if let Some(f) = fg {
            lines.push((format!("Frame gen: {}", f.status), p.text));
            if let Some((used, note)) = &app.fg_live {
                lines.push((format!("Running: {used}{}", if note.is_empty() { String::new() } else { format!(" ({note})") }), p.warn));
            }
            if let Some(r) = &f.reason {
                lines.push((format!("Reason: {r}"), p.warn));
            }
            if fg_on {
                lines.push((format!("Generated share ≈ {:.0}%", s.generated_share * 100.0), p.text));
            }
        }
        lines.push((format!("Video {}×{} → {}×{} · {} · {:.1} Mbps", st.width, st.height, s.out_w, s.out_h, if s.hdr.is_empty() { "SDR" } else { &s.hdr }, s.bitrate / 1e6), p.text));
        lines.push((format!("Display {:.2} Hz · sync {}", app.display_fps, fg.map(|f| f.video_sync.as_str()).unwrap_or("audio")), p.text));
        lines.push((format!("GPU {} ({})", app.caps.gpu_name, app.caps.gpu.label()), p.text));
        if st.path.contains("://") {
            lines.push((format!("Cache {:.1} s · {}%", st.cache_seconds, st.cache_percent), p.text));
        }
        if app.party.is_some() {
            let worst = app.pui.members.iter().map(|m| m.offset_ms.abs()).max().unwrap_or(0);
            let ping = app.pui.members.iter().map(|m| m.ping_ms).max().unwrap_or(0);
            lines.push((format!("Xen offset ≤ {worst} ms · ping ≤ {ping} ms"), p.text));
        }
    }
    let font = FontId::new(12.5, egui::FontFamily::Monospace);
    let w = lines.iter().map(|(l, _)| ui.painter().layout_no_wrap(l.clone(), font.clone(), Color32::WHITE).size().x).fold(0.0, f32::max) + 24.0;
    let graph_h = if level >= 3 { 54.0 } else { 0.0 };
    let h = lines.len() as f32 * 18.0 + 16.0 + graph_h;
    let r = Rect::from_min_size(rect.left_top() + vec2(16.0, 76.0), vec2(w.max(260.0), h));
    let painter = ui.painter();
    painter.rect_filled(r, 10.0, OVER_VIDEO);
    for (i, (l, c)) in lines.iter().enumerate() {
        painter.text(r.left_top() + vec2(12.0, 8.0 + i as f32 * 18.0), Align2::LEFT_TOP, l, font.clone(), *c);
    }
    if level >= 3 && !s.frame_times.is_empty() {
        // Frame-pacing graph: uneven pacing shows as a jagged line.
        let g = Rect::from_min_size(pos2(r.left() + 12.0, r.bottom() - graph_h - 4.0), vec2(r.width() - 24.0, graph_h - 8.0));
        painter.rect_stroke(g, 4.0, Stroke::new(1.0, p.border), egui::StrokeKind::Inside);
        let maxv = s.frame_times.iter().copied().fold(1.0, f32::max).max(50.0);
        let n = s.frame_times.len();
        let pts: Vec<egui::Pos2> = s.frame_times.iter().enumerate().map(|(i, v)| pos2(g.left() + g.width() * i as f32 / (n.max(2) - 1) as f32, g.bottom() - g.height() * (v / maxv))).collect();
        painter.add(egui::Shape::line(pts, Stroke::new(1.25, p.accent)));
    }
}

fn info_panel(app: &App, ui: &mut egui::Ui, rect: Rect, p: &Palette) {
    let st = &app.player.st;
    let size = app.current_path().and_then(|p| std::fs::metadata(p).ok()).map(|m| crate::util::fmt_bytes(m.len())).unwrap_or_default();
    let mut lines = vec![
        st.path.clone(),
        format!("{}×{} · {:.3} fps · {} · {}", st.width, st.height, st.fps, st.codec, if st.hwdec.is_empty() || st.hwdec == "no" { "software decode".into() } else { st.hwdec.clone() }),
        format!("{} · {}", fmt_time(st.duration), size),
    ];
    for t in &st.tracks {
        lines.push(format!("{} {}{}", if t.kind == "sub" { "Sub" } else if t.kind == "audio" { "Audio" } else { "Video" }, t.label(), if t.selected { "  ◀" } else { "" }));
    }
    let font = FontId::new(12.5, egui::FontFamily::Monospace);
    let h = lines.len() as f32 * 18.0 + 20.0;
    let r = Rect::from_min_size(rect.right_top() + vec2(-520.0, 76.0), vec2(500.0, h));
    ui.painter().rect_filled(r, 12.0, OVER_VIDEO);
    for (i, l) in lines.iter().enumerate() {
        let shown: String = l.chars().take(70).collect();
        ui.painter().text(r.left_top() + vec2(12.0, 10.0 + i as f32 * 18.0), Align2::LEFT_TOP, shown, font.clone(), if i == 0 { p.accent } else { OVER_VIDEO_TEXT });
    }
}

fn island(app: &mut App, ui: &mut egui::Ui, rect: Rect, p: &Palette) {
    let width = (rect.width() - 28.0).min(1240.0);
    let pos = pos2(rect.center().x - width / 2.0, rect.bottom() - 104.0);
    let narrow = width < 720.0;
    egui::Area::new(egui::Id::new("island")).fixed_pos(pos).order(egui::Order::Foreground).show(ui.ctx(), |ui| {
        let fill = if app.s.interface.reduce_transparency { Color32::from_rgb(9, 21, 24) } else { OVER_VIDEO };
        egui::Frame::new().fill(fill).corner_radius(20).inner_margin(egui::Margin::symmetric(14, 10)).stroke(Stroke::new(1.0, Color32::from_white_alpha(18))).show(ui, |ui| {
            ui.set_width(width - 28.0);
            ui.visuals_mut().override_text_color = Some(OVER_VIDEO_TEXT);
            seek_bar(app, ui, p);
            ui.horizontal(|ui| {
                ui.spacing_mut().item_spacing.x = 4.0;
                let playing = !app.player.st.paused;
                let (r, resp) = ui.allocate_exact_size(vec2(44.0, 44.0), Sense::click());
                resp.widget_info(|| egui::WidgetInfo::labeled(egui::WidgetType::Button, true, if playing { "Pause" } else { "Play" }));
                ui.painter().rect_filled(r, 12.0, OVER_VIDEO_TEXT);
                icons::paint(ui.painter(), r.shrink(12.0), if playing { Icon::Pause } else { Icon::Play }, Color32::from_rgb(0x11, 0x16, 0x19));
                if resp.clicked() {
                    app.run("toggle-pause");
                }
                if !narrow {
                    if icons::button(ui, Icon::Prev, "Previous", false, p.accent).clicked() {
                        app.run("playlist-prev");
                    }
                    if icons::button(ui, Icon::Next, "Next", false, p.accent).clicked() {
                        app.run("playlist-next");
                    }
                }
                let muted = app.player.st.muted;
                if icons::button(ui, if muted { Icon::Mute } else { Icon::Volume }, "Mute (M)", false, p.accent).clicked() {
                    app.run("cycle mute");
                }
                let mut vol = app.player.st.volume as f32;
                ui.spacing_mut().slider_width = if narrow { 70.0 } else { 110.0 };
                let vr = ui.add(egui::Slider::new(&mut vol, 0.0..=app.s.audio.max_volume as f32).show_value(false).trailing_fill(true)).on_hover_text(format!("Volume {:.0}%{}", vol, if vol > 100.0 { " · boost" } else { "" }));
                if vr.changed() {
                    app.player.set_f64("volume", vol as f64);
                    app.base.audio.volume = vol as f64;
                }
                if vr.hovered() {
                    let sc = ui.input(|i| i.smooth_scroll_delta.y);
                    if sc.abs() > 0.5 {
                        let step = if ui.input(|i| i.modifiers.shift) { 1.0 } else { 5.0 };
                        app.player.set_f64("volume", (vol as f64 + step * sc.signum() as f64).clamp(0.0, app.s.audio.max_volume));
                    }
                }
                let st = &app.player.st;
                let remaining = app.s.interface.show_remaining;
                let t = if remaining { format!("-{} / {}", fmt_time(st.duration - st.time), fmt_time(st.duration)) } else { format!("{} / {}", fmt_time(st.time), fmt_time(st.duration)) };
                if ui.add(egui::Label::new(RichText::new(t).monospace().size(13.5)).sense(Sense::click())).clicked() {
                    app.base.interface.show_remaining = !remaining;
                    app.s.interface.show_remaining = !remaining;
                }
                // Right-hand controls need about 520 px; drop the clock rather than overlap them.
                if app.s.interface.show_ends_at && st.duration > 0.0 && ui.available_width() > 680.0 {
                    let left = (st.duration - st.time) / st.speed.max(0.1);
                    let end = chrono::Local::now() + chrono::Duration::seconds(left as i64);
                    ui.label(RichText::new(format!("· ends {}", end.format("%-I:%M %p"))).color(OVER_VIDEO_TEXT.gamma_multiply(0.8)));
                }
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    if icons::button(ui, Icon::Fullscreen, "Full screen (Enter)", app.ui.fullscreen, p.accent).clicked() {
                        app.run("toggle-fullscreen");
                    }
                    if icons::button(ui, Icon::More, "More (command palette)", false, p.accent).clicked() {
                        app.run("palette");
                    }
                    if !narrow && icons::button(ui, Icon::Pip, "Picture in picture (P)", app.ui.pip, p.accent).clicked() {
                        app.run("toggle-pip");
                    }
                    let party_label = if app.pui.unread > 0 { format!("Party ({} unread)", app.pui.unread) } else { "Party".into() };
                    if icons::button(ui, Icon::Party, &party_label, app.party.is_some(), p.people).clicked() {
                        if app.party.is_some() {
                            app.run("toggle-dock party");
                        } else {
                            app.ui.dialog = Dialog::StartParty;
                        }
                    }
                    if icons::button(ui, Icon::List, "Playlist (Ctrl+E)", app.ui.dock == Some(crate::app::Dock::Playlist), p.accent).clicked() {
                        app.run("toggle-dock playlist");
                    }
                    let enh_active = app.s.framegen.enabled || app.s.upscaling.preset != "off";
                    let er = icons::button(ui, Icon::Sparkle, "Picture: upscaling and frame generation", enh_active, p.accent);
                    egui::Popup::menu(&er).id(egui::Id::new("picture-pop")).show(|ui| {
                        picture_menu(app, ui, p);
                    });
                    if !narrow {
                        let ar = icons::button(ui, Icon::Audio, "Audio track", false, p.accent);
                        egui::Popup::menu(&ar).id(egui::Id::new("audio-pop")).show(|ui| track_menu(app, ui, "audio"));
                    }
                    let cr = icons::button(ui, Icon::Captions, "Subtitles", app.s.subtitles.visible, p.accent);
                    egui::Popup::menu(&cr).id(egui::Id::new("sub-pop")).show(|ui| track_menu(app, ui, "sub"));
                    let sp = app.player.st.speed;
                    let sr = ui.add(egui::Button::new(RichText::new(format!("{}×", trim_num(sp))).monospace()).frame(false).min_size(vec2(40.0, 36.0)));
                    egui::Popup::menu(&sr).id(egui::Id::new("speed-pop")).show(|ui| {
                        for v in [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 3.0, 4.0] {
                            if ui.selectable_label((sp - v).abs() < 0.01, format!("{}×", trim_num(v))).clicked() {
                                app.run(&format!("set speed {v}"));
                            }
                        }
                    });
                    if let Some(p2) = &app.party {
                        let n = app.pui.members.len().max(1);
                        let worst = app.pui.members.iter().map(|m| m.offset_ms.abs()).max().unwrap_or(0);
                        let health = if worst < 100 { "in sync" } else if worst < 1000 { "adjusting" } else { "out of sync" };
                        ui.label(RichText::new(format!("{n} watching · {health}")).color(p.people).size(12.5)).on_hover_text(app.pui.members.iter().map(|m| format!("{}: {} ms, ping {} ms", m.nick, m.offset_ms, m.ping_ms)).collect::<Vec<_>>().join("\n"));
                        let _ = p2;
                    }
                });
            });
        });
    });
}

fn trim_num(v: f64) -> String {
    let s = format!("{v:.2}");
    s.trim_end_matches('0').trim_end_matches('.').to_string()
}

fn track_menu(app: &mut App, ui: &mut egui::Ui, kind: &str) {
    let tracks: Vec<_> = app.player.st.tracks.iter().filter(|t| t.kind == kind).cloned().collect();
    let prop = if kind == "audio" { "aid" } else { "sid" };
    if kind == "sub" && ui.selectable_label(!tracks.iter().any(|t| t.selected), "Off").clicked() {
        let _ = app.player.set("sid", "no");
    }
    for t in &tracks {
        if ui.selectable_label(t.selected, t.label()).clicked() {
            let _ = app.player.set(prop, &t.id.to_string());
        }
    }
    if tracks.is_empty() {
        ui.label("No tracks");
    }
    if kind == "sub" {
        ui.separator();
        if ui.button("Second track…").clicked() {
            app.run("cycle secondary-sid");
        }
        if ui.button("Load file…").clicked() {
            app.run("open-subtitle");
        }
        if ui.button("Two-point sync…").clicked() {
            app.run("sync-mode");
        }
        ui.horizontal(|ui| {
            ui.label(format!("Delay {:+.0} ms", app.player.st.sub_delay * 1000.0));
            if ui.small_button("−").clicked() {
                app.run("sub-delay -");
            }
            if ui.small_button("+").clicked() {
                app.run("sub-delay +");
            }
        });
    } else {
        ui.separator();
        ui.horizontal(|ui| {
            ui.label(format!("Delay {:+.0} ms", app.player.st.audio_delay * 1000.0));
            if ui.small_button("−").clicked() {
                app.run("add audio-delay -0.05");
            }
            if ui.small_button("+").clicked() {
                app.run("add audio-delay 0.05");
            }
        });
    }
}

/// Quick "Picture" panel: upscaling presets with GPU load and frame generation tier/mode (DESIGN §9 Picture).
fn picture_menu(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    ui.set_width(360.0);
    ui.label(RichText::new("Upscaling").family(theme::bold()));
    for pr in crate::enhance::UPSCALE_PRESETS.iter().filter(|x| x.id != "custom") {
        let sel = app.s.upscaling.preset == pr.id;
        ui.horizontal(|ui| {
            if ui.selectable_label(sel, pr.name).clicked() {
                app.run(&format!("upscale {}", pr.id));
            }
            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.label(RichText::new(pr.load).size(11.0).color(p.muted));
            });
        });
    }
    if let Some(n) = &app.up.note {
        ui.label(RichText::new(n).size(11.5).color(p.warn));
    }
    ui.separator();
    ui.horizontal(|ui| {
        ui.label(RichText::new("Frame generation").family(theme::bold()));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            let mut on = app.base.framegen.enabled;
            if widgets::switch(ui, p, &mut on, "Frame generation") {
                app.run("framegen toggle");
            }
        });
    });
    let mut tier = app.base.framegen.tier.clone();
    if widgets::segmented(ui, p, &mut tier, &[("auto", "Auto"), ("blend", "T0"), ("flow", "T1"), ("rife", "T2"), ("cpu", "T3")]) {
        app.run(&format!("framegen {tier}"));
    }
    let mut mode = app.base.framegen.mode.clone();
    if widgets::segmented(ui, p, &mut mode, &[("adaptive", "Match display"), ("fixed", "Fixed")]) {
        app.base.framegen.mode = mode;
        app.save_settings();
    }
    if app.base.framegen.mode == "fixed" {
        let mut m = app.base.framegen.multiplier.to_string();
        if widgets::segmented(ui, p, &mut m, &[("2", "2×"), ("3", "3×"), ("4", "4×")]) {
            app.base.framegen.multiplier = m.parse().unwrap_or(2);
            app.save_settings();
        }
    }
    if let Some(f) = &app.fg {
        ui.label(RichText::new(&f.status).monospace().size(11.5).color(p.muted));
        if let Some(r) = &f.reason {
            ui.label(RichText::new(r).size(11.5).color(p.warn));
        }
    }
    ui.separator();
    ui.horizontal(|ui| {
        if ui.button("Compare (hold B)").clicked() {
            app.run("compare-hold");
        }
        if ui.button("All settings").clicked() {
            app.run("settings-framegen");
        }
    });
}

fn seek_bar(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    let st = app.player.st.clone();
    let w = ui.available_width();
    let (rect, resp) = ui.allocate_exact_size(vec2(w, 22.0), Sense::click_and_drag());
    let dur = st.duration.max(0.001);
    let x_of = |t: f64| rect.left() + (t / dur).clamp(0.0, 1.0) as f32 * rect.width();
    let rail = Rect::from_center_size(rect.center(), vec2(rect.width(), if resp.hovered() || resp.dragged() { 6.0 } else { 4.0 }));
    let painter = ui.painter();
    painter.rect_filled(rail, 3.0, Color32::from_white_alpha(40));
    // Buffered range (streams)
    if st.cache_seconds > 0.0 {
        painter.rect_filled(Rect::from_min_max(pos2(x_of(st.time), rail.top()), pos2(x_of(st.time + st.cache_seconds), rail.bottom())), 3.0, Color32::from_white_alpha(70));
    }
    painter.rect_filled(Rect::from_min_max(rail.min, pos2(x_of(st.time), rail.bottom())), 3.0, p.accent);
    // A-B loop
    if let Some(a) = st.ab_a {
        let b = st.ab_b.unwrap_or(a);
        painter.rect_filled(Rect::from_min_max(pos2(x_of(a), rail.top() - 2.0), pos2(x_of(b).max(x_of(a) + 2.0), rail.bottom() + 2.0)), 2.0, p.warn.gamma_multiply(0.6));
    }
    // Chapter gaps
    for c in st.chapters.iter().skip(1) {
        let x = x_of(c.time);
        painter.line_segment([pos2(x, rail.top()), pos2(x, rail.bottom())], Stroke::new(2.0, Color32::from_rgb(9, 21, 24)));
    }
    // Party faces ride the bar at their real offset (M6).
    for m in app.pui.members.iter().filter(|m| !m.host || app.party.as_ref().map(|p| !p.is_host).unwrap_or(false)) {
        let t = st.time + m.offset_ms as f64 / 1000.0;
        let c = pos2(x_of(t), rail.top() - 10.0);
        let col = widgets::parse_color(&m.color);
        painter.circle_filled(c, 7.0, col);
        if m.offset_ms.abs() > 1000 {
            painter.circle_stroke(c, 9.0, Stroke::new(1.0, p.bad));
        }
        let initial: String = m.nick.chars().next().map(|c| c.to_uppercase().collect()).unwrap_or_default();
        painter.text(c, Align2::CENTER_CENTER, initial, FontId::new(9.0, theme::bold()), Color32::from_rgb(0x11, 0x16, 0x19));
    }
    painter.circle_filled(pos2(x_of(st.time), rail.center().y), if resp.hovered() || resp.dragged() { 7.0 } else { 5.5 }, OVER_VIDEO_TEXT);
    let mut target = None;
    if let Some(pos) = resp.hover_pos() {
        let t = ((pos.x - rect.left()) / rect.width()) as f64 * dur;
        let chapter = st.chapters.iter().rev().find(|c| c.time <= t).and_then(|c| c.title.clone()).map(|c| format!(" · {c}")).unwrap_or_default();
        let label = format!("{}{}", fmt_time(t), chapter);
        let galley = painter.layout_no_wrap(label, FontId::new(12.5, egui::FontFamily::Monospace), OVER_VIDEO_TEXT);
        let tip = Rect::from_center_size(pos2(pos.x.clamp(rect.left() + galley.size().x / 2.0 + 8.0, rect.right() - galley.size().x / 2.0 - 8.0), rect.top() - 22.0), galley.size() + vec2(14.0, 8.0));
        painter.rect_filled(tip, 8.0, OVER_VIDEO);
        painter.galley(tip.min + vec2(7.0, 4.0), galley, OVER_VIDEO_TEXT);
        if resp.clicked() || resp.dragged() {
            target = Some(t);
        }
        let sc = ui.input(|i| i.smooth_scroll_delta.y);
        if sc.abs() > 0.5 {
            let step = if ui.input(|i| i.modifiers.shift) { 1 } else { 5 };
            app.run(&format!("seek {}", if sc > 0.0 { step } else { -step }));
        }
    }
    resp.widget_info(|| egui::WidgetInfo::slider(true, st.time, format!("{} of {}", fmt_time(st.time), fmt_time(st.duration))));
    if let Some(t) = target {
        let flag = if resp.dragged() && !resp.drag_stopped() { "absolute+keyframes" } else { "absolute" };
        let _ = app.player.cmd(&["seek", &format!("{t:.3}"), flag]);
        if resp.drag_stopped() || resp.clicked() {
            app.run(&format!("seek-absolute {t:.3}"));
        }
    }
}

pub fn toasts(app: &mut App, ctx: &egui::Context, p: &Palette) {
    if app.toasts.is_empty() {
        return;
    }
    let mut run: Option<String> = None;
    let mut close: Option<String> = None;
    egui::Area::new(egui::Id::new("toasts")).anchor(Align2::RIGHT_TOP, vec2(-16.0, 56.0)).order(egui::Order::Tooltip).interactable(true).show(ctx, |ui| {
        ui.set_max_width(420.0);
        for t in app.toasts.iter().rev() {
            let accent = match t.kind {
                ToastKind::Info => p.accent,
                ToastKind::Warn => p.warn,
                ToastKind::Bad => p.bad,
                ToastKind::Person => p.people,
            };
            egui::Frame::new().fill(OVER_VIDEO).corner_radius(12).inner_margin(12).stroke(Stroke::new(1.0, accent.gamma_multiply(0.7))).show(ui, |ui| {
                ui.set_width(396.0);
                ui.horizontal(|ui| {
                    let (r, _) = ui.allocate_exact_size(vec2(4.0, 18.0), Sense::hover());
                    ui.painter().rect_filled(r, 2.0, accent);
                    ui.add(egui::Label::new(RichText::new(&t.text).color(OVER_VIDEO_TEXT)).wrap());
                });
                ui.horizontal(|ui| {
                    if let Some((label, cmd)) = &t.action {
                        if ui.add(egui::Button::new(RichText::new(label).color(p.on_accent)).fill(accent).corner_radius(8)).clicked() {
                            run = Some(cmd.clone());
                            close = Some(t.id.clone());
                        }
                    }
                    if ui.add(egui::Button::new(RichText::new("Dismiss").color(OVER_VIDEO_TEXT)).frame(false)).clicked() {
                        close = Some(t.id.clone());
                    }
                });
            });
            ui.add_space(8.0);
        }
    });
    if let Some(id) = close {
        app.toasts.retain(|t| t.id != id);
    }
    if let Some(c) = run {
        app.run(&c);
    }
}
