//! Command palette and dialogs.

use super::theme::{self, Palette};
use super::widgets;
use crate::app::{App, Dialog, ToastKind};
use crate::util::fmt_time;
use egui::{vec2, RichText};
use fuzzy_matcher::FuzzyMatcher;
use std::path::{Path, PathBuf};

pub fn palette(app: &mut App, ctx: &egui::Context, p: &Palette) {
    if !app.ui.palette_open {
        return;
    }
    let matcher = fuzzy_matcher::skim::SkimMatcherV2::default();
    let q = app.ui.palette_query.clone();
    let mut items: Vec<(i64, String, String, String)> = crate::commands::PALETTE
        .iter()
        .filter_map(|(c, t, g)| {
            let score = if q.is_empty() { Some(0) } else { matcher.fuzzy_match(&format!("{t} {g} {c}"), &q) };
            score.map(|s| (s, c.to_string(), t.to_string(), g.to_string()))
        })
        .collect();
    if !q.is_empty() {
        for r in app.db.as_ref().map(|d| d.recent(30, "")).unwrap_or_default() {
            if let Some(s) = matcher.fuzzy_match(&r.title, &q) {
                items.push((s - 5, format!("open {}", r.path), r.title.clone(), "Recent".into()));
            }
        }
        // Anything typed that looks like a command can run directly ("set speed 1.5").
        items.push((-1000, q.clone(), format!("Run \"{q}\""), "Command".into()));
    }
    items.sort_by(|a, b| b.0.cmp(&a.0));
    items.truncate(60);
    let n = items.len();
    let (up, down, enter) = ctx.input(|i| (i.key_pressed(egui::Key::ArrowUp), i.key_pressed(egui::Key::ArrowDown), i.key_pressed(egui::Key::Enter)));
    if down {
        app.ui.palette_sel = (app.ui.palette_sel + 1).min(n.saturating_sub(1));
    }
    if up {
        app.ui.palette_sel = app.ui.palette_sel.saturating_sub(1);
    }
    let mut run: Option<String> = None;
    let modal = egui::Modal::new(egui::Id::new("palette")).show(ctx, |ui| {
        ui.set_width(560.0);
        let te = ui.add(egui::TextEdit::singleline(&mut app.ui.palette_query).hint_text("Type a command, setting or file").desired_width(f32::INFINITY));
        te.request_focus();
        if te.changed() {
            app.ui.palette_sel = 0;
        }
        egui::ScrollArea::vertical().max_height(420.0).show(ui, |ui| {
            for (i, (_, cmd, title, group)) in items.iter().enumerate() {
                let sel = i == app.ui.palette_sel;
                let sc = crate::commands::shortcut_for(&app.keymap, cmd).unwrap_or_default();
                let r = ui.add(egui::Button::selectable(sel, RichText::new(format!("{title}"))).shortcut_text(format!("{group}   {sc}")).min_size(vec2(540.0, 30.0)));
                if sel {
                    r.scroll_to_me(None);
                }
                if r.clicked() {
                    run = Some(cmd.clone());
                }
            }
        });
        if enter {
            run = items.get(app.ui.palette_sel).map(|x| x.1.clone());
        }
    });
    if modal.should_close() {
        app.ui.palette_open = false;
    }
    if let Some(c) = run {
        app.ui.palette_open = false;
        app.run(&c);
    }
    let _ = p;
}

fn modal<R>(ctx: &egui::Context, id: &str, width: f32, title: &str, add: impl FnOnce(&mut egui::Ui) -> R) -> (bool, R) {
    let r = egui::Modal::new(egui::Id::new(id)).show(ctx, |ui| {
        ui.set_width(width);
        ui.label(RichText::new(title).family(theme::display()).size(26.0));
        ui.add_space(6.0);
        add(ui)
    });
    (r.should_close(), r.inner)
}

pub fn show(app: &mut App, ctx: &egui::Context, p: &Palette) {
    let d = app.ui.dialog.clone();
    let mut close = false;
    match d {
        Dialog::None => return,
        Dialog::OpenUrl => {
            let (c, go) = modal(ctx, "url", 520.0, "Open a link", |ui| {
                widgets::muted(ui, p, "Direct media (mp4, mkv, m3u8, mpd), RTSP/RTMP, or any page yt-dlp supports. Party codes work here too.");
                let te = ui.add(egui::TextEdit::singleline(&mut app.ui.url_input).hint_text("https://…").desired_width(f32::INFINITY));
                te.request_focus();
                let mut go = te.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter));
                ui.horizontal(|ui| {
                    go |= widgets::primary(ui, p, "Play").clicked();
                    if ui.button("Paste").clicked() {
                        if let Ok(t) = arboard::Clipboard::new().and_then(|mut c| c.get_text()) {
                            app.ui.url_input = t.trim().into();
                        }
                    }
                });
                go
            });
            if go {
                let u = app.ui.url_input.clone();
                app.ui.dialog = Dialog::None;
                app.open_url(&u);
                return;
            }
            close = c;
        }
        Dialog::GotoTime => {
            let (c, go) = modal(ctx, "goto", 380.0, "Go to time", |ui| {
                widgets::muted(ui, p, "Type 1:23:45, 83m, 1h20m or seconds.");
                let te = ui.add(egui::TextEdit::singleline(&mut app.ui.goto_input).hint_text("1:23:45").desired_width(f32::INFINITY));
                te.request_focus();
                if !app.ui.goto_error.is_empty() {
                    ui.label(RichText::new(&app.ui.goto_error).color(p.bad));
                }
                let enter = te.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter));
                enter || widgets::primary(ui, p, "Go").clicked()
            });
            if go {
                match crate::util::parse_time(&app.ui.goto_input) {
                    Some(t) if t <= app.player.st.duration || app.player.st.duration <= 0.0 => {
                        app.ui.dialog = Dialog::None;
                        app.run(&format!("seek-absolute {t}"));
                        return;
                    }
                    Some(_) => app.ui.goto_error = format!("That's past the end ({}).", fmt_time(app.player.st.duration)),
                    None => app.ui.goto_error = "Use a time like 1:23:45 or 83m.".into(),
                }
            }
            close = c;
        }
        Dialog::StartParty => {
            let (c, go) = modal(ctx, "start", 520.0, "Start a party", |ui| {
                widgets::muted(ui, p, "Everyone plays their own copy of the file; only timing and chat travel. The party runs on this computer: keep it awake, and guests who connect directly can see your IP address.");
                ui.label("Party name");
                ui.text_edit_singleline(&mut app.pui.form_name);
                ui.label("Password (optional)");
                ui.add(egui::TextEdit::singleline(&mut app.pui.form_password).password(true));
                ui.label("Your name");
                ui.text_edit_singleline(&mut app.base.xen.nickname);
                ui.checkbox(&mut app.base.xen.everyone_controls, "Everyone can play, pause and seek");
                ui.checkbox(&mut app.base.xen.wait_for_everyone, "Wait for everyone when someone is buffering");
                ui.checkbox(&mut app.base.xen.upnp, "Open a port on my router (UPnP) for friends elsewhere");
                ui.add_space(6.0);
                widgets::muted(ui, p, "You're responsible for what you share. Xen is meant for friends.");
                ui.horizontal(|ui| {
                    let go = widgets::primary(ui, p, "Start party").clicked();
                    if widgets::ghost(ui, p, "Cancel").clicked() {
                        app.ui.dialog = Dialog::None;
                    }
                    go
                })
                .inner
            });
            if go {
                app.save_settings();
                app.start_party();
                return;
            }
            close = c;
        }
        Dialog::JoinParty => {
            let (c, go) = modal(ctx, "join", 520.0, "Join a party", |ui| {
                ui.label("Party code or xen:// link");
                ui.add(egui::TextEdit::singleline(&mut app.pui.form_code).hint_text("xen1-…").desired_width(f32::INFINITY));
                match crate::xen::Invite::decode(&app.pui.form_code) {
                    Ok(i) if !app.pui.form_code.is_empty() => {
                        ui.label(RichText::new(format!("Host key {} · {} address(es)", i.fingerprint(), i.addrs.len())).color(p.ok).size(12.0));
                    }
                    Err(e) if !app.pui.form_code.is_empty() => {
                        ui.label(RichText::new(e).color(p.bad).size(12.0));
                    }
                    _ => {}
                }
                ui.label("Your name");
                ui.text_edit_singleline(&mut app.base.xen.nickname);
                ui.label("Password (if the host set one)");
                ui.add(egui::TextEdit::singleline(&mut app.pui.form_password).password(true));
                widgets::muted(ui, p, "Open your copy of the same episode first; Xen checks that the files match.");
                ui.horizontal(|ui| {
                    let go = widgets::primary(ui, p, "Join").clicked();
                    if widgets::ghost(ui, p, "Cancel").clicked() {
                        app.ui.dialog = Dialog::None;
                    }
                    go
                })
                .inner
            });
            if go {
                app.save_settings();
                app.join_party();
                return;
            }
            close = c;
        }
        Dialog::Sync => close = sync_dialog(app, ctx, p),
        Dialog::SubTools => close = sub_tools(app, ctx, p),
        Dialog::Offline => close = offline(app, ctx, p),
        Dialog::Update => {
            let (c, act) = modal(ctx, "update", 560.0, "Update", |ui| {
                let mut act = None;
                match app.upd.found.clone() {
                    Some(u) => {
                        ui.label(RichText::new(format!("Xen {} is available (you have {}).", u.version, crate::updater::CURRENT)).family(theme::bold()));
                        if let Some(a) = &u.asset {
                            widgets::muted(ui, p, &format!("{} · {}", a.name, crate::util::fmt_bytes(a.size)));
                        }
                        egui::ScrollArea::vertical().max_height(260.0).show(ui, |ui| {
                            ui.label(&u.notes);
                        });
                        if app.upd.downloading {
                            ui.add(egui::ProgressBar::new(app.upd.progress.fraction()).show_percentage());
                        } else if app.upd.ready.is_some() {
                            ui.label(RichText::new("Downloaded and verified. It installs when you quit.").color(p.ok));
                            if widgets::primary(ui, p, "Restart now").clicked() {
                                act = Some("update-restart");
                            }
                        } else if !app.install_kind.self_updates() {
                            widgets::muted(ui, p, "This copy is updated by your package manager (apt, dnf...).");
                            if widgets::primary(ui, p, "Open release page").clicked() {
                                crate::util::open_external(&u.page);
                            }
                        } else {
                            ui.horizontal(|ui| {
                                if widgets::primary(ui, p, "Update now").clicked() {
                                    act = Some("download");
                                }
                                if ui.button("Later").clicked() {
                                    act = Some("later");
                                }
                                if ui.button("Skip this version").clicked() {
                                    act = Some("skip");
                                }
                            });
                        }
                    }
                    None => {
                        ui.label(format!("You have Xen {}.", crate::updater::CURRENT));
                        if let Some(e) = &app.upd.error {
                            ui.label(RichText::new(e).color(p.warn));
                        }
                        if widgets::primary(ui, p, if app.upd.checking { "Checking…" } else { "Check now" }).clicked() {
                            act = Some("check");
                        }
                    }
                }
                act
            });
            match act {
                Some("download") => app.download_update(),
                Some("later") => close = true,
                Some("skip") => {
                    if let Some(u) = &app.upd.found {
                        app.base.general.skipped_version = u.version.to_string();
                    }
                    app.upd.found = None;
                    app.save_settings();
                    close = true;
                }
                Some("check") => app.maybe_check_updates(true),
                Some(cmd) => app.run(cmd),
                None => {}
            }
            close |= c;
        }
        Dialog::WhatsNew => {
            let (c, ok) = modal(ctx, "new", 520.0, &format!("What's new in {}", crate::updater::CURRENT), |ui| {
                ui.label("Xen updated itself. See the full list of changes in the changelog.");
                ui.hyperlink_to("Open the changelog", "https://github.com/jeelnadaa/xen/blob/main/CHANGELOG.md");
                widgets::primary(ui, p, "Got it").clicked()
            });
            close = c || ok;
        }
        Dialog::History => {
            let (c, _) = modal(ctx, "history", 720.0, "History", |ui| {
                ui.horizontal(|ui| {
                    ui.add(egui::TextEdit::singleline(&mut app.ui.history_search).hint_text("Search").desired_width(260.0));
                    ui.checkbox(&mut app.base.general.incognito, "Incognito");
                    if ui.button("Export…").clicked() {
                        if let (Some(f), Some(db)) = (rfd::FileDialog::new().set_file_name("xen-history.json").save_file(), &app.db) {
                            let _ = std::fs::write(f, db.export_history());
                        }
                    }
                    if ui.button("Import…").clicked() {
                        if let (Some(f), Some(db)) = (rfd::FileDialog::new().add_filter("JSON", &["json"]).pick_file(), &app.db) {
                            let r = std::fs::read_to_string(f).map_err(|e| e.to_string()).and_then(|t| db.import_history(&t));
                            app.toasts.push(crate::app::Toast { id: "imp".into(), text: match r { Ok(n) => format!("Imported {n} entries"), Err(e) => e }, kind: ToastKind::Info, until: app.time + 4.0, action: None });
                        }
                    }
                    if ui.button("Clear all").clicked() {
                        if let Some(db) = &app.db {
                            db.clear_history();
                        }
                    }
                });
                let rows = app.db.as_ref().map(|d| d.recent(300, &app.ui.history_search)).unwrap_or_default();
                let mut open = None;
                let mut del = None;
                egui::ScrollArea::vertical().max_height(440.0).show(ui, |ui| {
                    for r in rows {
                        ui.horizontal(|ui| {
                            if ui.link(&r.title).clicked() {
                                open = Some(r.path.clone());
                            }
                            ui.label(RichText::new(if r.watched { "watched".into() } else { format!("{} / {}", fmt_time(r.position), fmt_time(r.duration)) }).color(p.muted).size(12.0));
                            if ui.small_button("Delete").clicked() {
                                del = Some(r.id.clone());
                            }
                        });
                    }
                });
                if let (Some(id), Some(db)) = (del, &app.db) {
                    db.delete(&id);
                }
                if let Some(pth) = open {
                    app.ui.dialog = Dialog::None;
                    app.open_paths(vec![PathBuf::from(pth)], true);
                }
            });
            close = c;
        }
        Dialog::Logs => {
            let (c, _) = modal(ctx, "logs", 820.0, "Logs", |ui| {
                ui.horizontal(|ui| {
                    if ui.button("Copy").clicked() {
                        if let Ok(mut cb) = arboard::Clipboard::new() {
                            let _ = cb.set_text(app.player.log.iter().cloned().collect::<Vec<_>>().join("\n"));
                        }
                    }
                    if ui.button("Open log folder").clicked() {
                        crate::util::open_external(&app.paths.logs.display().to_string());
                    }
                });
                egui::ScrollArea::vertical().max_height(480.0).stick_to_bottom(true).show(ui, |ui| {
                    for l in app.player.log.iter().rev().take(600).rev() {
                        ui.label(widgets::mono(l).size(11.5));
                    }
                });
            });
            close = c;
        }
        Dialog::About => {
            let (c, _) = modal(ctx, "about", 480.0, "Xen", |ui| {
                ui.label(format!("Version {}", crate::updater::CURRENT));
                widgets::muted(ui, p, "A free, open-source video player. GPL-3.0. Built on mpv (libmpv) and FFmpeg.");
                ui.hyperlink_to("Website", "https://xen.solarquack.in");
                ui.hyperlink_to("Source code", "https://github.com/jeelnadaa/xen");
                ui.label(RichText::new(format!("Data: {}", app.paths.root.display())).size(11.5).color(p.muted));
                widgets::muted(ui, p, "Fonts: Mozilla Headline, Mozilla Text, Spline Sans Mono (SIL OFL 1.1).");
            });
            close = c;
        }
        Dialog::Restore(list, idx, pos) => {
            let (c, act) = modal(ctx, "restore", 480.0, "Restore previous session?", |ui| {
                widgets::muted(ui, p, &format!("Xen closed unexpectedly last time. Your playlist ({} items) and position were saved.", list.len()));
                ui.horizontal(|ui| (widgets::primary(ui, p, "Restore").clicked(), ui.button("Not now").clicked())).inner
            });
            if act.0 {
                app.ui.dialog = Dialog::None;
                let paths: Vec<PathBuf> = list.iter().map(PathBuf::from).collect();
                app.playlist = paths.iter().map(|p| crate::app::PlItem { path: p.display().to_string(), title: p.file_stem().unwrap_or_default().to_string_lossy().into(), ..Default::default() }).collect();
                app.pending_start_set(pos);
                app.play_index(idx);
                return;
            }
            close = c || act.1;
        }
        Dialog::FgWarning => {
            let (c, ok) = modal(ctx, "fgwarn", 520.0, "About frame generation", |ui| {
                ui.label("Generated frames can show artifacts on fast motion and moving text. Sources around 24 fps give the best results. It adds a little latency, and Xen delays audio to keep sync.");
                widgets::primary(ui, p, "Don't show again").clicked()
            });
            if ok {
                app.base.framegen.warning_seen = true;
                app.save_settings();
            }
            close = c || ok;
        }
    }
    if close {
        app.ui.dialog = Dialog::None;
    }
}

fn sync_dialog(app: &mut App, ctx: &egui::Context, p: &Palette) -> bool {
    use crate::subs::{apply_transform, save, SaveMode, Transform};
    let now = app.player.st.time;
    let (c, _) = modal(ctx, "sync", 760.0, "Two-point subtitle sync", |ui| {
        if !app.sync.error.is_empty() && app.sync.file.is_none() {
            ui.label(RichText::new(&app.sync.error).color(p.warn));
            if ui.button("Load a subtitle file…").clicked() {
                app.run("open-subtitle");
            }
            return;
        }
        widgets::muted(ui, p, "1. Seek to where an early line is actually spoken, select that line, press Mark A.  2. Do the same near the end for Mark B.  3. Preview, then apply. One mark fixes an offset; two fix drift too.");
        ui.horizontal(|ui| {
            ui.label(widgets::mono(format!("Video at {}", fmt_time(now))));
            ui.add(egui::TextEdit::singleline(&mut app.sync.filter).hint_text("Find a line").desired_width(200.0));
        });
        let cues = app.sync.original.as_ref().map(|f| f.cues.clone()).unwrap_or_default();
        egui::ScrollArea::vertical().max_height(260.0).show(ui, |ui| {
            let f = app.sync.filter.to_lowercase();
            for (i, cue) in cues.iter().enumerate() {
                let text = cue.plain().replace('\n', " ");
                if !f.is_empty() && !text.to_lowercase().contains(&f) {
                    continue;
                }
                let mark = if app.sync.mark_a.map(|m| m.0 == cue.start).unwrap_or(false) { "A " } else if app.sync.mark_b.map(|m| m.0 == cue.start).unwrap_or(false) { "B " } else { "  " };
                if ui.selectable_label(app.sync.selected == Some(i), widgets::mono(format!("{mark}{}  {}", fmt_time(cue.start), text.chars().take(80).collect::<String>()))).clicked() {
                    app.sync.selected = Some(i);
                    let _ = app.player.cmd(&["seek", &format!("{}", cue.start), "absolute"]);
                }
            }
        });
        let sel = app.sync.selected.and_then(|i| cues.get(i)).map(|c| c.start);
        ui.horizontal(|ui| {
            if ui.add_enabled(sel.is_some(), egui::Button::new("Mark A (early)")).clicked() {
                app.sync.mark_a = sel.map(|s| (s, app.player.st.time));
            }
            if ui.add_enabled(sel.is_some(), egui::Button::new("Mark B (late)")).clicked() {
                app.sync.mark_b = sel.map(|s| (s, app.player.st.time));
            }
            if ui.button("Clear marks").clicked() {
                app.sync.mark_a = None;
                app.sync.mark_b = None;
            }
        });
        let t = app.sync.mark_a.map(|a| Transform::from_pairs(a, app.sync.mark_b));
        match &t {
            Some(Ok(t)) => {
                ui.label(widgets::mono(t.describe()).color(p.accent));
                if let Some(w) = t.sanity() {
                    ui.label(RichText::new(w).color(p.warn));
                }
            }
            Some(Err(e)) => {
                ui.label(RichText::new(e).color(p.bad));
            }
            None => {}
        }
        ui.horizontal(|ui| {
            ui.label("Or convert frame rate:");
            ui.add(egui::DragValue::new(&mut app.sync.fps_from).speed(0.01));
            ui.label("→");
            ui.add(egui::DragValue::new(&mut app.sync.fps_to).speed(0.01));
            if ui.button("Use").clicked() {
                let tr = Transform::fps(app.sync.fps_from, app.sync.fps_to);
                apply_live(app, tr);
            }
        });
        ui.separator();
        ui.horizontal(|ui| {
            if let Some(Ok(tr)) = t {
                if widgets::primary(ui, p, "Preview").clicked() {
                    apply_live(app, tr);
                }
            }
            if ui.add_enabled(!app.sync.undo.is_empty(), egui::Button::new("Undo")).clicked() {
                if let Some(prev) = app.sync.undo.pop() {
                    if let Some(cur) = app.sync.applied.take() {
                        app.sync.redo.push(cur);
                    }
                    apply_live_no_history(app, prev);
                }
            }
            if ui.add_enabled(!app.sync.redo.is_empty(), egui::Button::new("Redo")).clicked() {
                if let Some(next) = app.sync.redo.pop() {
                    apply_live(app, next);
                }
            }
            if ui.button("Original timing").clicked() {
                apply_live_no_history(app, Transform::IDENTITY);
                app.sync.applied = None;
            }
        });
        if let (Some(tr), Some(orig), Some(path)) = (app.sync.applied, app.sync.original.clone(), app.sync.sub_path.clone()) {
            ui.horizontal(|ui| {
                let synced = apply_transform(&orig, tr);
                let mut result = None;
                if ui.button("Save as new file").clicked() {
                    result = Some(save(&synced, &path, SaveMode::NewFile(orig.format)));
                }
                if ui.button("Overwrite (keeps a .bak)").clicked() {
                    result = Some(save(&synced, &path, SaveMode::Overwrite));
                }
                ui.label(RichText::new("Session only: just close this window.").color(p.muted).size(12.0));
                if let Some(r) = result {
                    match r {
                        Ok(out) => {
                            if let (Some(db), Some(id)) = (&app.db, &app.file_id) {
                                db.save_sub_sync(id, &out.display().to_string(), tr.a, tr.b, "");
                            }
                            app.toasts.push(crate::app::Toast { id: "sync".into(), text: format!("Saved {}", out.file_name().unwrap_or_default().to_string_lossy()), kind: ToastKind::Info, until: app.time + 4.0, action: None });
                        }
                        Err(e) => app.sync.error = e,
                    }
                }
            });
        }
        if !app.sync.error.is_empty() && app.sync.file.is_some() {
            ui.label(RichText::new(&app.sync.error).color(p.bad));
        }
    });
    c
}

/// Write the transformed subtitles to a temp file and swap mpv's track to it, keeping history.
fn apply_live(app: &mut App, tr: crate::subs::Transform) {
    if let Some(cur) = app.sync.applied {
        app.sync.undo.push(cur);
    } else {
        app.sync.undo.push(crate::subs::Transform::IDENTITY);
    }
    apply_live_no_history(app, tr);
}

fn apply_live_no_history(app: &mut App, tr: crate::subs::Transform) {
    let (Some(orig), Some(path)) = (app.sync.original.clone(), app.sync.sub_path.clone()) else { return };
    let synced = crate::subs::apply_transform(&orig, tr);
    let tmp = app.paths.cache.join(format!("preview.{}", orig.format.ext()));
    if std::fs::write(&tmp, crate::subs::serialize(&synced, orig.format)).is_ok() {
        let _ = app.player.cmd(&["sub-add", &tmp.to_string_lossy(), "select", &format!("{} (synced)", path.file_name().unwrap_or_default().to_string_lossy())]);
    }
    app.sync.file = Some(synced);
    app.sync.applied = Some(tr);
}

fn sub_tools(app: &mut App, ctx: &egui::Context, p: &Palette) -> bool {
    let video = app.current_path().filter(|p| !p.contains("://")).map(PathBuf::from);
    let duration = app.player.st.duration;
    let ffmpeg = app.modules.tool("ffmpeg", "ffmpeg");
    let (c, _) = modal(ctx, "subtools", 640.0, "Subtitle tools", |ui| {
        ui.horizontal(|ui| {
            ui.label("Subtitle file:");
            let name = app.ui.tools_sub.as_ref().map(|s| s.file_name().unwrap_or_default().to_string_lossy().into_owned()).unwrap_or_else(|| "none".into());
            ui.label(widgets::mono(name));
            if ui.button("Choose…").clicked() {
                let mut d = rfd::FileDialog::new().add_filter("Subtitles", crate::series::SUB_EXTS);
                if let Some(v) = video.as_ref().and_then(|v| v.parent()) {
                    d = d.set_directory(v);
                }
                app.ui.tools_sub = d.pick_file();
            }
        });
        ui.separator();
        ui.label(RichText::new("Convert").family(theme::bold()));
        ui.horizontal(|ui| {
            for f in crate::subs::Format::ALL {
                if ui.add_enabled(app.ui.tools_sub.is_some(), egui::Button::new(format!("To {}", f.ext().to_uppercase()))).clicked() {
                    let src = app.ui.tools_sub.clone().unwrap();
                    let r = crate::subs::read(&src, None).and_then(|s| crate::subs::save(&s, &src, crate::subs::SaveMode::Convert(f)));
                    let text = match r {
                        Ok(o) => format!("Saved {}", o.display()),
                        Err(e) => e,
                    };
                    app.toasts.push(crate::app::Toast { id: "conv".into(), text, kind: ToastKind::Info, until: app.time + 5.0, action: None });
                }
            }
        });
        ui.separator();
        let Some(ff) = ffmpeg.clone() else {
            ui.label(RichText::new("Embedding, burn-in and Whisper need FFmpeg. Install it in Settings › Modules.").color(p.warn));
            return;
        };
        let Some(v) = video.clone() else {
            ui.label(RichText::new("Open a local video first.").color(p.muted));
            return;
        };
        ui.label(RichText::new("Embed into the video").family(theme::bold()));
        ui.horizontal(|ui| {
            if ui.add_enabled(app.ui.tools_sub.is_some(), egui::Button::new("Soft embed (fast, lossless, new file)")).clicked() {
                let s = app.ui.tools_sub.clone().unwrap();
                let lang = s.file_stem().and_then(|x| x.to_str()).and_then(|x| x.rsplit('.').next()).filter(|l| l.len() <= 3).unwrap_or("").to_string();
                let c = app.ctx.clone();
                app.jobs.push(crate::tools::soft_embed(&ff, &v, &[(s, lang)], duration, move || c.request_repaint()));
            }
        });
        ui.horizontal(|ui| {
            let enc = crate::tools::encoders();
            egui::ComboBox::from_id_salt("enc").selected_text(enc[app.ui.tools_encoder.min(enc.len() - 1)].1).show_ui(ui, |ui| {
                for (i, (_, l)) in enc.iter().enumerate() {
                    ui.selectable_value(&mut app.ui.tools_encoder, i, *l);
                }
            });
            ui.add(egui::Slider::new(&mut app.ui.tools_crf, 14..=32).text("Quality (lower = better)"));
            if ui.add_enabled(app.ui.tools_sub.is_some(), egui::Button::new("Burn in")).clicked() {
                let s = app.ui.tools_sub.clone().unwrap();
                let c = app.ctx.clone();
                let trim = app.player.st.ab_a.zip(app.player.st.ab_b);
                app.jobs.push(crate::tools::burn_in(&ff, &v, &s, enc[app.ui.tools_encoder].0, app.ui.tools_crf, trim, duration, move || c.request_repaint()));
            }
        });
        widgets::muted(ui, p, "Burn-in uses the A-B loop as the trim range when one is set.");
        ui.separator();
        ui.label(RichText::new("Generate with Whisper (machine-generated)").family(theme::bold()));
        let whisper = app.modules.tool("whisper", "whisper-cli");
        let model = app.paths.modules.join("whisper").join("ggml-base.bin");
        match whisper {
            Some(w) if model.exists() => {
                ui.horizontal(|ui| {
                    ui.checkbox(&mut app.ui.tools_translate, "Translate to English");
                    if ui.button("Generate subtitles").clicked() {
                        let c = app.ctx.clone();
                        let work = app.paths.cache.join(format!("whisper-{}", crate::db::now()));
                        app.jobs.push(crate::tools::whisper(&ff, &w, &model, &v, app.ui.tools_translate, duration, &work, move || c.request_repaint()));
                    }
                });
            }
            _ => {
                ui.label(RichText::new("Install Whisper in Settings › Modules first.").color(p.muted));
            }
        }
        jobs_list(app, ui, p);
    });
    c
}

fn offline(app: &mut App, ctx: &egui::Context, p: &Palette) -> bool {
    let video = app.current_path().filter(|p| !p.contains("://")).map(PathBuf::from);
    let duration = app.player.st.duration;
    let src_fps = if app.player.st.fps > 0.0 { app.player.st.fps } else { 23.976 };
    let ffmpeg = app.modules.tool("ffmpeg", "ffmpeg");
    let (c, _) = modal(ctx, "offline", 620.0, "Offline processing", |ui| {
        widgets::muted(ui, p, "For machines that can't do it live: render a new file once, then play it anywhere. The original is never changed.");
        let (Some(ff), Some(v)) = (ffmpeg.clone(), video.clone()) else {
            ui.label(RichText::new("Needs FFmpeg (Settings › Modules) and an open local video.").color(p.warn));
            return;
        };
        let enc = crate::tools::encoders();
        egui::ComboBox::from_id_salt("enc2").selected_text(enc[app.ui.tools_encoder.min(enc.len() - 1)].1).show_ui(ui, |ui| {
            for (i, (_, l)) in enc.iter().enumerate() {
                ui.selectable_value(&mut app.ui.tools_encoder, i, *l);
            }
        });
        ui.separator();
        ui.label(RichText::new("Smooth motion").family(theme::bold()));
        ui.horizontal(|ui| {
            ui.add(egui::DragValue::new(&mut app.ui.tools_fps).range(30.0..=240.0).suffix(" fps"));
            if ui.button("FFmpeg motion interpolation").clicked() {
                let c = app.ctx.clone();
                app.jobs.push(crate::tools::interpolate_ffmpeg(&ff, &v, app.ui.tools_fps, enc[app.ui.tools_encoder].0, duration, move || c.request_repaint()));
            }
        });
        ui.horizontal(|ui| {
            ui.add(egui::Slider::new(&mut app.ui.tools_factor, 2..=4).suffix("×"));
            match app.modules.tool("rife-ncnn", "rife-ncnn-vulkan") {
                Some(r) => {
                    if ui.button("RIFE (GPU)").clicked() {
                        let c = app.ctx.clone();
                        let work = app.paths.cache.join(format!("rife-{}", crate::db::now()));
                        app.jobs.push(crate::tools::interpolate_rife(&ff, &r, &v, src_fps, app.ui.tools_factor, enc[app.ui.tools_encoder].0, duration, &work, move || c.request_repaint()));
                    }
                }
                None => {
                    ui.label(RichText::new("Install RIFE (offline) in Modules").color(p.muted));
                }
            }
        });
        ui.separator();
        ui.label(RichText::new("Upscale with Real-ESRGAN").family(theme::bold()));
        match app.modules.tool("realesrgan", "realesrgan-ncnn-vulkan") {
            Some(e) => {
                ui.horizontal(|ui| {
                    for (scale, anime, label) in [(2u32, true, "2× anime"), (4, true, "4× anime"), (4, false, "4× general")] {
                        if ui.button(label).clicked() {
                            let c = app.ctx.clone();
                            let work = app.paths.cache.join(format!("esrgan-{}", crate::db::now()));
                            app.jobs.push(crate::tools::upscale_esrgan(&ff, &e, &v, src_fps, scale, anime, enc[app.ui.tools_encoder].0, duration, &work, move || c.request_repaint()));
                        }
                    }
                });
                widgets::muted(ui, p, "Slow and needs disk space for the frames (cleaned up afterwards).");
            }
            None => {
                ui.label(RichText::new("Install Real-ESRGAN (offline) in Modules").color(p.muted));
            }
        }
        jobs_list(app, ui, p);
    });
    c
}

fn jobs_list(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    if app.jobs.is_empty() {
        return;
    }
    ui.separator();
    for j in &app.jobs {
        ui.horizontal(|ui| {
            ui.label(RichText::new(&j.title).family(theme::bold()));
            ui.add(egui::ProgressBar::new(*j.progress.lock().unwrap()).desired_width(200.0).show_percentage());
            if ui.button("Cancel").clicked() {
                j.cancel();
            }
        });
        ui.label(RichText::new(j.detail.lock().unwrap().clone()).size(12.0).color(p.muted));
    }
    let _ = Path::new("");
}
