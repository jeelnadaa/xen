//! Side dock: Playlist, Party and Subtitles tabs (DESIGN §7 Dock).

use super::icons::{self, Icon};
use super::theme::{self, Palette};
use super::widgets;
use crate::app::{App, Dialog, Dock};
use crate::util::fmt_time;
use egui::{vec2, Align, Layout, RichText, Sense, Stroke};

pub fn show(app: &mut App, ui: &mut egui::Ui, p: &Palette, d: Dock) {
    ui.horizontal(|ui| {
        for (tab, label, icon) in [(Dock::Playlist, "Playlist", Icon::List), (Dock::Party, "Party", Icon::Party), (Dock::Subtitles, "Subtitles", Icon::Captions)] {
            let sel = d == tab;
            let text = if tab == Dock::Party && app.pui.unread > 0 { format!("{label} ({})", app.pui.unread) } else { label.to_string() };
            let r = ui.add(egui::Button::new(RichText::new(text).color(if sel { p.accent } else { p.muted })).frame(false).min_size(vec2(0.0, 32.0)));
            if sel {
                ui.painter().line_segment([r.rect.left_bottom(), r.rect.right_bottom()], Stroke::new(2.0, p.accent));
            }
            if r.clicked() {
                app.ui.dock = Some(tab);
                if tab == Dock::Party {
                    app.pui.unread = 0;
                }
            }
            let _ = icon;
        }
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            if icons::button(ui, Icon::Close, "Close panel", false, p.accent).clicked() {
                app.ui.dock = None;
            }
        });
    });
    ui.separator();
    match d {
        Dock::Playlist => playlist(app, ui, p),
        Dock::Party => party(app, ui, p),
        Dock::Subtitles => subtitles(app, ui, p),
    }
}

fn playlist(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    if !app.series_title.is_empty() {
        let eps: Vec<_> = app.playlist.iter().filter(|i| i.gap.is_none()).collect();
        let watched = eps.iter().filter(|i| i.watched).count();
        ui.label(RichText::new(&app.series_title).family(theme::display()).size(22.0));
        widgets::muted(ui, p, &format!("Detected series · {watched} of {} watched", eps.len()));
    } else {
        ui.label(RichText::new(format!("{} items", app.playlist.iter().filter(|i| i.gap.is_none()).count())).family(theme::bold()));
    }
    ui.horizontal_wrapped(|ui| {
        ui.menu_button("Sort", |ui| {
            for (k, label) in [("name", "Name (natural)"), ("date", "Date modified"), ("size", "Size"), ("shuffle", "Shuffle"), ("reverse", "Reverse")] {
                if ui.button(label).clicked() {
                    sort_playlist(app, k);
                    ui.close();
                }
            }
        });
        ui.menu_button("At the end", |ui| {
            for (k, label) in [("next", "Play next"), ("stop", "Stop"), ("loop", "Loop"), ("close", "Close Xen")] {
                if ui.selectable_label(app.base.playback.end_of_file == k, label).clicked() {
                    app.base.playback.end_of_file = k.into();
                    app.save_settings();
                }
            }
        });
        if ui.button("Add…").clicked() {
            if let Some(files) = rfd::FileDialog::new().pick_files() {
                app.open_paths(files, false);
            }
        }
        if ui.button("Save…").clicked() {
            app.run("save-playlist");
        }
    });
    ui.add_space(4.0);
    let mut play: Option<usize> = None;
    let mut remove: Option<usize> = None;
    let mut move_to: Option<(usize, usize)> = None;
    let mut play_next: Option<usize> = None;
    egui::ScrollArea::vertical().auto_shrink([false; 2]).show(ui, |ui| {
        let n = app.playlist.len();
        for i in 0..n {
            let item = app.playlist[i].clone();
            if let Some(g) = &item.gap {
                ui.horizontal(|ui| {
                    ui.add_space(8.0);
                    ui.label(RichText::new(format!("··· {g}")).color(p.warn).size(12.0));
                });
                continue;
            }
            let current = app.current == Some(i);
            let (rect, resp) = ui.allocate_exact_size(vec2(ui.available_width(), 50.0), Sense::click_and_drag());
            let bg = if current { p.accent.linear_multiply(0.14) } else if resp.hovered() { p.raised } else { egui::Color32::TRANSPARENT };
            ui.painter().rect_filled(rect, 8.0, bg);
            if app.ui.drag_from.is_some() && resp.hovered() {
                ui.painter().line_segment([rect.left_top(), rect.right_top()], Stroke::new(2.0, p.accent));
            }
            let color = if item.missing { p.muted } else { p.text };
            ui.painter().text(rect.left_top() + vec2(10.0, 7.0), egui::Align2::LEFT_TOP, if item.label.is_empty() { "" } else { &item.label }, egui::FontId::new(11.0, egui::FontFamily::Monospace), p.muted);
            let title: String = item.title.chars().take(44).collect();
            ui.painter().text(rect.left_top() + vec2(10.0, 22.0), egui::Align2::LEFT_TOP, title, egui::FontId::new(13.5, if current { theme::bold() } else { egui::FontFamily::Proportional }), color);
            let state = if item.missing { "Missing" } else if item.watched { "Watched" } else if current { "Now playing" } else if item.progress > 0.02 { "Partial" } else { "" };
            ui.painter().text(rect.right_top() + vec2(-10.0, 8.0), egui::Align2::RIGHT_TOP, state, egui::FontId::new(11.0, egui::FontFamily::Proportional), if current { p.accent } else { p.muted });
            if item.progress > 0.0 && !item.watched {
                let bar = egui::Rect::from_min_size(rect.left_bottom() + vec2(10.0, -4.0), vec2((rect.width() - 20.0) * item.progress, 2.0));
                ui.painter().rect_filled(bar, 1.0, p.accent);
            }
            if resp.double_clicked() || (resp.clicked() && !current) {
                play = Some(i);
            }
            if resp.drag_started() {
                app.ui.drag_from = Some(i);
            }
            if resp.hovered() && ui.input(|inp| inp.pointer.any_released()) {
                if let Some(from) = app.ui.drag_from.take() {
                    if from != i {
                        move_to = Some((from, i));
                    }
                }
            }
            resp.context_menu(|ui| {
                if ui.button("Play").clicked() {
                    play = Some(i);
                    ui.close();
                }
                if ui.button("Play next").clicked() {
                    play_next = Some(i);
                    ui.close();
                }
                if ui.button("Move to top").clicked() {
                    move_to = Some((i, 0));
                    ui.close();
                }
                if ui.button("Move to bottom").clicked() {
                    move_to = Some((i, n - 1));
                    ui.close();
                }
                if ui.button("Show in folder").clicked() {
                    crate::util::reveal(std::path::Path::new(&item.path));
                    ui.close();
                }
                if ui.button("Remove").clicked() {
                    remove = Some(i);
                    ui.close();
                }
            });
            // Keyboard reorder for the focused row (Alt+Up / Alt+Down).
            if resp.has_focus() {
                if ui.input(|inp| inp.modifiers.alt && inp.key_pressed(egui::Key::ArrowUp)) && i > 0 {
                    move_to = Some((i, i - 1));
                }
                if ui.input(|inp| inp.modifiers.alt && inp.key_pressed(egui::Key::ArrowDown)) && i + 1 < n {
                    move_to = Some((i, i + 1));
                }
            }
        }
        if ui.input(|i| i.pointer.any_released()) {
            app.ui.drag_from = None;
        }
    });
    let cur_path = app.current_path();
    let mut changed = false;
    if let Some((from, to)) = move_to {
        let it = app.playlist.remove(from);
        app.playlist.insert(to.min(app.playlist.len()), it);
        changed = true;
    }
    if let Some(i) = play_next {
        if let Some(c) = app.current {
            let it = app.playlist.remove(i);
            let at = if i < c { c } else { c + 1 };
            app.playlist.insert(at.min(app.playlist.len()), it);
            changed = true;
        }
    }
    if let Some(i) = remove {
        app.playlist.remove(i);
        changed = true;
    }
    if changed {
        app.current = cur_path.and_then(|c| app.playlist.iter().position(|x| x.path == c));
        // Remember the corrected order for this series (SPEC §5).
        if !app.series_key.is_empty() {
            let order: Vec<String> = app.playlist.iter().filter(|x| x.gap.is_none()).map(|x| x.path.clone()).collect();
            if let Some(db) = &app.db {
                db.set_series_order(&app.series_key, &app.series_title, &order);
            }
        }
        app.persist_session();
    }
    if let Some(i) = play {
        app.play_index(i);
    }
}

fn sort_playlist(app: &mut App, how: &str) {
    let cur = app.current_path();
    app.playlist.retain(|i| i.gap.is_none());
    match how {
        "date" => app.playlist.sort_by_key(|i| std::fs::metadata(&i.path).and_then(|m| m.modified()).ok()),
        "size" => app.playlist.sort_by_key(|i| std::fs::metadata(&i.path).map(|m| m.len()).unwrap_or(0)),
        "shuffle" => {
            use rand::seq::SliceRandom;
            app.playlist.shuffle(&mut rand::rng());
        }
        "reverse" => app.playlist.reverse(),
        _ => app.playlist.sort_by(|a, b| crate::series::natural_cmp(&a.path, &b.path)),
    }
    app.current = cur.and_then(|c| app.playlist.iter().position(|x| x.path == c));
    app.persist_session();
}

fn party(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    if app.party.is_none() {
        ui.add_space(20.0);
        ui.label(RichText::new("Watch together").family(theme::display()).size(26.0));
        widgets::muted(ui, p, "Start a party from this computer, or join a friend's with a code. No account, no server.");
        ui.add_space(12.0);
        if widgets::primary(ui, p, "Start a party").clicked() {
            app.ui.dialog = Dialog::StartParty;
        }
        if widgets::ghost(ui, p, "Join with a code").clicked() {
            app.ui.dialog = Dialog::JoinParty;
        }
        return;
    }
    let is_host = app.party.as_ref().map(|x| x.is_host).unwrap_or(false);
    ui.label(RichText::new(&app.pui.party_name).family(theme::display()).size(22.0));
    if is_host {
        widgets::muted(ui, p, &app.pui.reach.clone());
        ui.horizontal(|ui| {
            ui.label(widgets::mono(format!("Key {}", app.pui.fingerprint)));
            if ui.button("Copy invite").clicked() {
                app.run("party-copy-invite");
            }
        });
    }
    ui.add_space(4.0);
    ui.label(RichText::new(format!("People ({})", app.pui.members.len())).family(theme::bold()));
    let mut kick = None;
    for m in app.pui.members.clone() {
        ui.horizontal(|ui| {
            widgets::avatar(ui, &m.nick, widgets::parse_color(&m.color), 22.0);
            ui.label(format!("{}{}", m.nick, if m.host { " (host)" } else { "" }));
            if !m.host {
                widgets::status_dot(ui, p, m.offset_ms);
                let state = if m.buffering { "buffering".to_string() } else { format!("{:+} ms · ping {} ms", m.offset_ms, m.ping_ms) };
                ui.label(RichText::new(state).size(11.5).color(p.muted));
                if !m.same_file {
                    widgets::chip(ui, p, "different file", p.warn);
                }
                if is_host && ui.small_button("Remove").clicked() {
                    kick = Some(m.id);
                }
            }
        });
    }
    if let (Some(id), Some(party)) = (kick, &app.party) {
        party.kick(id);
    }
    ui.separator();
    ui.horizontal(|ui| {
        for e in ["😂", "😮", "🔥", "😭", "👏", "❤"] {
            if ui.button(e).clicked() {
                if let Some(party) = &app.party {
                    party.react(e);
                }
            }
        }
    });
    let input_h = 44.0;
    let avail = ui.available_height() - input_h - 16.0;
    let mut jump: Option<f64> = None;
    egui::ScrollArea::vertical().max_height(avail.max(80.0)).stick_to_bottom(true).auto_shrink([false; 2]).show(ui, |ui| {
        let re = regex::Regex::new(r"\b(\d{1,2}:\d{2}(?::\d{2})?)\b").unwrap();
        for line in &app.pui.chat {
            if line.system {
                ui.vertical_centered(|ui| ui.label(RichText::new(&line.text).size(11.5).color(p.muted)));
                continue;
            }
            ui.horizontal_wrapped(|ui| {
                widgets::avatar(ui, &line.from, widgets::parse_color(&line.color), 20.0);
                ui.label(RichText::new(&line.from).family(theme::bold()));
                let ts = chrono::DateTime::from_timestamp(line.ts, 0).map(|d| d.with_timezone(&chrono::Local).format("%H:%M").to_string()).unwrap_or_default();
                ui.label(RichText::new(ts).size(11.0).color(p.muted));
            });
            // Timestamp links: "12:40" becomes a jump.
            ui.horizontal_wrapped(|ui| {
                ui.add_space(26.0);
                let mut last = 0;
                for m in re.find_iter(&line.text) {
                    ui.label(&line.text[last..m.start()]);
                    if ui.link(RichText::new(m.as_str()).color(p.accent).monospace()).clicked() {
                        jump = crate::util::parse_time(m.as_str());
                    }
                    last = m.end();
                }
                ui.label(&line.text[last..]);
            });
        }
    });
    if let Some(t) = jump {
        app.run(&format!("seek-absolute {t}"));
    }
    ui.horizontal(|ui| {
        let te = ui.add(egui::TextEdit::singleline(&mut app.pui.input).hint_text("Message · type 12:40 to share a moment").desired_width(ui.available_width() - 48.0));
        let send = icons::button(ui, Icon::Send, "Send message", true, p.accent).clicked() || (te.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)));
        if send && !app.pui.input.trim().is_empty() {
            if let Some(party) = &app.party {
                party.say(app.pui.input.trim());
            }
            app.pui.input.clear();
            te.request_focus();
        }
    });
    if ui.button(if is_host { "End party" } else { "Leave party" }).clicked() {
        app.run("party-leave");
    }
}

fn subtitles(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    ui.label(RichText::new("Tracks").family(theme::bold()));
    let tracks: Vec<_> = app.player.st.tracks.iter().filter(|t| t.kind == "sub").cloned().collect();
    if tracks.is_empty() {
        widgets::muted(ui, p, "No subtitles in this file. Load one, search online, or generate them with Whisper.");
    }
    for t in &tracks {
        if ui.selectable_label(t.selected, t.label()).clicked() {
            let _ = app.player.set("sid", &t.id.to_string());
        }
    }
    ui.horizontal(|ui| {
        if ui.button("Load file…").clicked() {
            app.run("open-subtitle");
        }
        if ui.button("Search online…").clicked() {
            app.run("subtitle-search");
        }
    });
    ui.separator();
    ui.label(RichText::new("Timing").family(theme::bold()));
    ui.horizontal(|ui| {
        ui.label(widgets::mono(format!("{:+.0} ms", app.player.st.sub_delay * 1000.0)));
        for (l, c) in [("−1 s", "add sub-delay -1"), ("−100", "sub-delay -"), ("+100", "sub-delay +"), ("+1 s", "add sub-delay 1"), ("Reset", "sub-delay 0")] {
            if ui.small_button(l).clicked() {
                app.run(c);
            }
        }
    });
    if widgets::ghost(ui, p, "Two-point sync…").clicked() {
        app.run("sync-mode");
    }
    ui.separator();
    ui.label(RichText::new("Style").family(theme::bold()));
    let mut changed = false;
    changed |= ui.add(egui::Slider::new(&mut app.base.subtitles.size, 20.0..=90.0).text("Size")).changed();
    changed |= ui.add(egui::Slider::new(&mut app.base.subtitles.border_size, 0.0..=6.0).text("Outline")).changed();
    changed |= ui.add(egui::Slider::new(&mut app.base.subtitles.margin_y, 0..=200).text("Position from bottom")).changed();
    changed |= ui.checkbox(&mut app.base.subtitles.background_box, "Background box").changed();
    changed |= ui.checkbox(&mut app.base.subtitles.bold, "Bold").changed();
    ui.horizontal(|ui| {
        ui.label("ASS styling");
        changed |= widgets::combo(ui, "assov", &mut app.base.subtitles.ass_override, &[("no", "Keep original"), ("scale", "Scale only"), ("force", "Force my style")]);
    });
    if changed {
        app.save_settings();
    }
    ui.separator();
    if ui.button("Convert, embed or generate…").clicked() {
        app.run("subtitle-tools");
    }
    let _ = fmt_time;
}
