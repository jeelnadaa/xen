//! Settings (SPEC §15): 14 searchable groups. Changes save to xen.toml immediately.

use super::theme::{self, Palette};
use super::widgets::{self, row};
use crate::app::App;
use crate::modules::State as ModState;
use egui::{vec2, RichText};

pub const GROUPS: &[(&str, &str)] = &[
    ("General", "startup history incognito update beta single instance session language"),
    ("Playback", "resume auto next up next end of file watched speed seek skip intro series gaps click wheel sleep"),
    ("Video", "decoder hardware hwdec hdr tone mapping deband dither icc deinterlace brightness contrast screenshot"),
    ("Upscaling", "upscale fsr fsrcnnx anime4k ravu nnedi3 shader scaler sharpen custom"),
    ("Frame generation", "frame generation interpolation rife flow blend cpu tier fps multiplier flow scale scene battery"),
    ("Audio", "volume boost normalize night downmix device exclusive passthrough language delay"),
    ("Subtitles", "subtitle language font size color outline box ass encoding opensubtitles whisper"),
    ("Controls", "keys keyboard shortcuts bindings rebind conflicts mouse wheel"),
    ("Interface", "theme dark light oled contrast accent scale large transparency motion osd overlay ends at toast"),
    ("Streaming", "yt-dlp stream quality codec cookies cache user agent protocols"),
    ("Profiles", "profile anime movies low power streaming rules conditions"),
    ("Modules", "modules shaders ffmpeg yt-dlp rife esrgan whisper vapoursynth download install"),
    ("Hardware", "gpu hardware tier renderer vapoursynth detect"),
    ("Advanced", "config raw editor ipc log portable mpv options reset safe mode"),
];

pub fn show(app: &mut App, ctx: &egui::Context, p: &Palette) {
    if !app.ui.settings_open {
        return;
    }
    let mut open = true;
    let size = ctx.content_rect().size();
    let win = vec2((size.x - 48.0).clamp(560.0, 1000.0), (size.y - 170.0).clamp(380.0, 720.0));
    egui::Window::new(RichText::new("Settings").family(theme::display()).size(26.0))
        .id(egui::Id::new("settings-window"))
        .open(&mut open)
        .collapsible(false)
        .resizable(false)
        .fixed_size(win)
        .anchor(egui::Align2::CENTER_CENTER, vec2(0.0, 18.0))
        .show(ctx, |ui| {
            ui.set_min_size(win);
            ui.horizontal_top(|ui| {
                ui.vertical(|ui| {
                    ui.set_width(210.0);
                    ui.add(egui::TextEdit::singleline(&mut app.ui.settings_search).hint_text("Search settings").desired_width(200.0));
                    let q = app.ui.settings_search.to_lowercase();
                    for (i, (name, kw)) in GROUPS.iter().enumerate() {
                        let hit = q.is_empty() || name.to_lowercase().contains(&q) || kw.contains(&q);
                        if !hit {
                            continue;
                        }
                        if ui.add_sized(vec2(200.0, 32.0), egui::Button::selectable(app.ui.settings_group == i, *name)).clicked() {
                            app.ui.settings_group = i;
                        }
                    }
                });
                ui.separator();
                ui.vertical(|ui| {
                    egui::ScrollArea::vertical().id_salt("settings-scroll").auto_shrink([false; 2]).show(ui, |ui| {
                        ui.set_width(ui.available_width() - 12.0);
                        let before = app.base.clone();
                        group(app, ui, p);
                        if app.base != before {
                            app.save_settings();
                        }
                    });
                });
            });
        });
    if !open {
        app.ui.settings_open = false;
    }
}

fn group(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    let g = app.ui.settings_group;
    widgets::heading(ui, GROUPS[g].0, 30.0);
    ui.add_space(6.0);
    let b = &mut app.base;
    match g {
        0 => {
            row(ui, p, "Check for updates", "Asks GitHub for the latest release at most once a day. Sends nothing about you.", |ui| {
                widgets::switch(ui, p, &mut b.general.check_updates, "Check for updates");
            });
            row(ui, p, "Install updates automatically", "Downloads in the background, verifies SHA-256, installs when you quit.", |ui| {
                widgets::switch(ui, p, &mut b.general.auto_install, "Install updates automatically");
            });
            row(ui, p, "Beta channel", "Also offer pre-releases.", |ui| {
                widgets::switch(ui, p, &mut b.general.beta_channel, "Beta channel");
            });
            row(ui, p, "Remember history", "Resume positions and the recent list.", |ui| {
                widgets::switch(ui, p, &mut b.general.history, "Remember history");
            });
            row(ui, p, "Incognito", "Play without saving anything.", |ui| {
                widgets::switch(ui, p, &mut b.general.incognito, "Incognito");
            });
            row(ui, p, "Opening a file while Xen runs", "", |ui| {
                widgets::combo(ui, "single", &mut b.general.single_instance, &[("replace", "Replace what's playing"), ("append", "Add to playlist"), ("new", "Open a new window")]);
            });
            row(ui, p, "Offer to restore the last session after a crash", "", |ui| {
                widgets::switch(ui, p, &mut b.general.restore_session, "Restore session");
            });
            ui.horizontal(|ui| {
                ui.label(RichText::new(format!("Version {} · {:?} install", crate::updater::CURRENT, app.install_kind)).color(p.muted));
                if ui.button("Check now").clicked() {
                    app.run("check-updates");
                }
            });
        }
        1 => {
            row(ui, p, "Resume where you left off", "", |ui| {
                widgets::switch(ui, p, &mut b.playback.resume, "Resume");
            });
            row(ui, p, "Detect series in the folder", "Lines up the other episodes when you open one.", |ui| {
                widgets::switch(ui, p, &mut b.playback.series_detection, "Series detection");
            });
            row(ui, p, "Show missing episodes", "A marker where numbering skips.", |ui| {
                widgets::switch(ui, p, &mut b.playback.show_gaps, "Show gaps");
            });
            row(ui, p, "Play the next episode automatically", "", |ui| {
                widgets::switch(ui, p, &mut b.playback.auto_next, "Auto next");
            });
            row(ui, p, "Up next countdown", "Seconds before the next episode starts.", |ui| {
                ui.add(egui::Slider::new(&mut b.playback.up_next_seconds, 0..=20).suffix(" s"));
            });
            row(ui, p, "At the end of the playlist", "", |ui| {
                widgets::combo(ui, "eof", &mut b.playback.end_of_file, &[("next", "Play next"), ("stop", "Stop"), ("loop", "Loop"), ("close", "Close Xen")]);
            });
            row(ui, p, "Mark as watched at", "", |ui| {
                ui.add(egui::Slider::new(&mut b.playback.watched_percent, 50.0..=100.0).suffix(" %"));
            });
            row(ui, p, "Reset speed for each file", "", |ui| {
                widgets::switch(ui, p, &mut b.playback.reset_speed_per_file, "Reset speed");
            });
            row(ui, p, "Show Skip opening / credits", "Uses chapter names like OP, Opening, ED, Credits.", |ui| {
                widgets::switch(ui, p, &mut b.playback.show_skip_intro, "Skip intro");
            });
            row(ui, p, "Single click pauses", "Double-click always toggles full screen.", |ui| {
                widgets::switch(ui, p, &mut b.playback.single_click_pause, "Click to pause");
            });
            row(ui, p, "Mouse wheel over video", "", |ui| {
                widgets::combo(ui, "wheel", &mut b.playback.wheel, &[("volume", "Volume"), ("seek", "Seek")]);
            });
            row(ui, p, "Keep the screen awake while playing", "", |ui| {
                widgets::switch(ui, p, &mut b.playback.prevent_sleep, "Prevent sleep");
            });
            row(ui, p, "Show video info when a file opens", "", |ui| {
                widgets::switch(ui, p, &mut b.playback.info_on_open, "Info on open");
            });
        }
        2 => {
            row(ui, p, "Hardware decoding", "Falls back to the CPU automatically if a file fails.", |ui| {
                widgets::combo(ui, "hwdec", &mut b.video.hwdec, &[("auto", "Auto"), ("on", "Always on"), ("copy", "Copy-back (compatibility)"), ("off", "Off (CPU)")]);
            });
            row(ui, p, "Force CPU decoding for", "Comma-separated codecs, e.g. hevc,av1", |ui| {
                let mut s = b.video.hwdec_software_codecs.join(",");
                if ui.text_edit_singleline(&mut s).changed() {
                    b.video.hwdec_software_codecs = s.split(',').map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect();
                }
            });
            row(ui, p, "HDR to SDR tone mapping", "", |ui| {
                widgets::combo(ui, "tm", &mut b.video.tone_mapping, &[("auto", "Auto"), ("bt.2390", "BT.2390"), ("spline", "Spline"), ("mobius", "Mobius"), ("hable", "Hable"), ("clip", "Clip")]);
            });
            row(ui, p, "Dynamic peak detection", "", |ui| {
                widgets::switch(ui, p, &mut b.video.hdr_peak_detect, "Peak detection");
            });
            row(ui, p, "Deband", "Smooths colour banding in gradients.", |ui| {
                widgets::switch(ui, p, &mut b.video.deband, "Deband");
            });
            row(ui, p, "Dither", "", |ui| {
                widgets::switch(ui, p, &mut b.video.dither, "Dither");
            });
            row(ui, p, "Use the display's ICC profile", "", |ui| {
                widgets::switch(ui, p, &mut b.video.icc_auto, "ICC");
            });
            row(ui, p, "Deinterlace", "", |ui| {
                widgets::combo(ui, "deint", &mut b.video.deinterlace, &[("auto", "Auto"), ("yes", "Always"), ("no", "Never")]);
            });
            for (label, v) in [("Brightness", &mut b.video.brightness), ("Contrast", &mut b.video.contrast), ("Saturation", &mut b.video.saturation), ("Gamma", &mut b.video.gamma), ("Hue", &mut b.video.hue)] {
                row(ui, p, label, "", |ui| {
                    ui.add(egui::Slider::new(v, -100..=100));
                });
            }
            row(ui, p, "Screenshot format", &format!("Saved to {}", app.paths.screenshots.display()), |ui| {
                widgets::combo(ui, "ssf", &mut b.video.screenshot_format, &[("png", "PNG"), ("jpg", "JPEG"), ("webp", "WebP")]);
            });
        }
        3 => {
            widgets::muted(ui, p, "Upscaling runs on the GPU while the video plays, before subtitles are drawn.");
            for pr in crate::enhance::UPSCALE_PRESETS {
                ui.horizontal(|ui| {
                    if ui.radio(b.upscaling.preset == pr.id, RichText::new(pr.name).family(theme::bold())).clicked() {
                        b.upscaling.preset = pr.id.into();
                    }
                    ui.label(RichText::new(format!("{} · load: {}", pr.summary, pr.load)).color(p.muted).size(12.0));
                });
            }
            if let Some(n) = &app.up.note {
                ui.label(RichText::new(n).color(p.warn));
            }
            row(ui, p, "Only upscale when the video is smaller than the window", "", |ui| {
                widgets::switch(ui, p, &mut b.upscaling.only_below_display, "Only below display");
            });
            row(ui, p, "Step down when frames drop", "Switches to a lighter preset and tells you.", |ui| {
                widgets::switch(ui, p, &mut b.upscaling.auto_step_down, "Auto step-down");
            });
            ui.label(RichText::new("Custom shaders (applied in order)").family(theme::bold()));
            let mut remove = None;
            let mut swap = None;
            let n = b.upscaling.custom_shaders.len();
            for (i, s) in b.upscaling.custom_shaders.iter_mut().enumerate() {
                ui.horizontal(|ui| {
                    ui.checkbox(&mut s.enabled, "");
                    ui.label(widgets::mono(std::path::Path::new(&s.path).file_name().unwrap_or_default().to_string_lossy()));
                    if i > 0 && ui.small_button("↑").clicked() {
                        swap = Some((i, i - 1));
                    }
                    if i + 1 < n && ui.small_button("↓").clicked() {
                        swap = Some((i, i + 1));
                    }
                    if ui.small_button("Remove").clicked() {
                        remove = Some(i);
                    }
                });
            }
            if let Some((a, c)) = swap {
                b.upscaling.custom_shaders.swap(a, c);
            }
            if let Some(i) = remove {
                b.upscaling.custom_shaders.remove(i);
            }
            if ui.button("Add shader (.glsl / .hook)…").clicked() {
                if let Some(f) = rfd::FileDialog::new().add_filter("mpv shaders", &["glsl", "hook"]).pick_file() {
                    b.upscaling.custom_shaders.push(crate::config::CustomShader { path: f.display().to_string(), enabled: true });
                    b.upscaling.preset = "custom".into();
                }
            }
        }
        4 => {
            let fg = &mut b.framegen;
            row(ui, p, "Frame generation", "Generates frames between real ones for smoother motion. If a method fails, playback continues.", |ui| {
                widgets::switch(ui, p, &mut fg.enabled, "Frame generation");
            });
            ui.label(RichText::new("Method").family(theme::bold()));
            widgets::segmented(ui, p, &mut fg.tier, &[("auto", "Auto"), ("blend", "T0 Blend"), ("flow", "T1 Motion flow"), ("rife", "T2 RIFE AI"), ("cpu", "T3 CPU")]);
            for (t, what, note) in crate::enhance::TIERS {
                ui.label(RichText::new(format!("{}: {what} {note}", t.label())).size(12.0).color(p.muted));
            }
            if fg.tier == "auto" {
                ui.label(RichText::new(format!("Auto picks {} for this computer ({} GPU{}).", crate::enhance::resolve_auto(&app.caps).label(), app.caps.gpu.label(), if app.caps.vapoursynth { ", VapourSynth found" } else { ", no VapourSynth" })).color(p.accent));
            }
            row(ui, p, "Mode", "Match display fills to your refresh rate (24 fps on 60 Hz = 2.5×).", |ui| {
                widgets::segmented(ui, p, &mut fg.mode, &[("adaptive", "Match display"), ("fixed", "Fixed")]);
            });
            row(ui, p, "Fixed multiplier", "Used in Fixed mode.", |ui| {
                ui.add(egui::Slider::new(&mut fg.multiplier, 2..=8).suffix("×"));
            });
            row(ui, p, "Target fps", "0 = your display's refresh rate.", |ui| {
                ui.add(egui::DragValue::new(&mut fg.target_fps).range(0.0..=480.0).speed(1.0));
            });
            row(ui, p, "Quality preset", "", |ui| {
                widgets::segmented(ui, p, &mut fg.quality, &[("fast", "Fast"), ("balanced", "Balanced"), ("quality", "Quality"), ("ultra", "Ultra")]);
            });
            row(ui, p, "Flow scale", "Lower is faster with fewer artifacts on fast motion, but less precise.", |ui| {
                ui.add(egui::Slider::new(&mut fg.flow_scale, 30..=100).suffix(" %"));
            });
            row(ui, p, "Performance mode", "Lighter model. Turns on by itself when frames drop.", |ui| {
                widgets::switch(ui, p, &mut fg.performance_mode, "Performance mode");
            });
            row(ui, p, "Content", "Animation avoids smearing drawings held for 2 or 3 frames.", |ui| {
                widgets::segmented(ui, p, &mut fg.content, &[("live", "Live action"), ("animation", "Animation"), ("screen", "Screen recording")]);
            });
            row(ui, p, "Blend kernel (T0)", "", |ui| {
                widgets::combo(ui, "tscale", &mut fg.blend_kernel, &[("oversample", "Oversample (sharp)"), ("linear", "Linear"), ("mitchell", "Mitchell (smooth)"), ("catmull_rom", "Catmull-Rom"), ("sphinx", "Sphinx")]);
            });
            row(ui, p, "Scene-cut sensitivity", "Higher skips interpolation at more cuts.", |ui| {
                ui.add(egui::Slider::new(&mut fg.scene_change, 0.0..=1.0));
            });
            row(ui, p, "Turn off for sources above", "60 fps content rarely needs it.", |ui| {
                ui.add(egui::Slider::new(&mut fg.max_source_fps, 30.0..=120.0).suffix(" fps"));
            });
            row(ui, p, "Pause on battery", "", |ui| {
                widgets::switch(ui, p, &mut fg.pause_on_battery, "Pause on battery");
            });
            row(ui, p, "Step down automatically", "Flow scale, then performance mode, then a lighter tier, then off.", |ui| {
                widgets::switch(ui, p, &mut fg.auto_step_down, "Auto step-down");
            });
            row(ui, p, "RIFE model path", "Optional folder with a RIFE ncnn model for T2.", |ui| {
                ui.text_edit_singleline(&mut fg.rife_model);
            });
            if let Some(f) = &app.fg {
                ui.label(widgets::mono(&f.status).color(p.accent));
            }
        }
        5 => {
            let a = &mut b.audio;
            row(ui, p, "Maximum volume", "Above 100% boosts quiet files.", |ui| {
                ui.add(egui::Slider::new(&mut a.max_volume, 100.0..=200.0).suffix(" %"));
            });
            row(ui, p, "Night mode", "Evens out loud and quiet parts.", |ui| {
                widgets::switch(ui, p, &mut a.normalize, "Night mode");
            });
            row(ui, p, "Downmix to stereo", "", |ui| {
                widgets::switch(ui, p, &mut a.downmix_stereo, "Downmix");
            });
            row(ui, p, "Output device", "auto, or an mpv device name.", |ui| {
                ui.text_edit_singleline(&mut a.device);
            });
            row(ui, p, "Exclusive mode", "WASAPI / CoreAudio exclusive output.", |ui| {
                widgets::switch(ui, p, &mut a.exclusive, "Exclusive");
            });
            row(ui, p, "Passthrough (AC3, E-AC3, DTS, TrueHD)", "Send compressed audio to your receiver.", |ui| {
                widgets::switch(ui, p, &mut a.passthrough, "Passthrough");
            });
            row(ui, p, "Preferred audio languages", "Comma-separated, in order.", |ui| {
                ui.text_edit_singleline(&mut a.preferred_languages);
            });
        }
        6 => {
            let s = &mut b.subtitles;
            row(ui, p, "Preferred languages", "Comma-separated, e.g. eng,en", |ui| {
                ui.text_edit_singleline(&mut s.preferred_languages);
            });
            row(ui, p, "Load matching subtitle files", "Same name, Subs/ and Subtitles/ folders, .en.srt suffixes.", |ui| {
                widgets::switch(ui, p, &mut s.auto_load, "Auto load");
            });
            row(ui, p, "Font", "", |ui| {
                ui.text_edit_singleline(&mut s.font);
            });
            row(ui, p, "Size", "", |ui| {
                ui.add(egui::Slider::new(&mut s.size, 20.0..=90.0));
            });
            row(ui, p, "Text colour", "Hex, e.g. #FFFFFF", |ui| {
                ui.text_edit_singleline(&mut s.color);
            });
            row(ui, p, "Outline", "", |ui| {
                ui.add(egui::Slider::new(&mut s.border_size, 0.0..=6.0));
            });
            row(ui, p, "Background box", "", |ui| {
                widgets::switch(ui, p, &mut s.background_box, "Background box");
            });
            row(ui, p, "ASS styling", "", |ui| {
                widgets::combo(ui, "ass", &mut s.ass_override, &[("no", "Keep original"), ("scale", "Scale only"), ("force", "Force my style")]);
            });
            row(ui, p, "Delay step", "Hold Alt for the fine step.", |ui| {
                ui.add(egui::DragValue::new(&mut s.step_ms).range(10..=2000).suffix(" ms"));
                ui.add(egui::DragValue::new(&mut s.fine_step_ms).range(1..=500).suffix(" ms"));
            });
            row(ui, p, "Encoding", "auto detects UTF-8, Shift-JIS, GBK, Big5, Windows-125x...", |ui| {
                ui.text_edit_singleline(&mut s.encoding);
            });
            row(ui, p, "OpenSubtitles API key", "Optional, for your own account.", |ui| {
                ui.add(egui::TextEdit::singleline(&mut s.opensubtitles_api_key).password(true));
            });
        }
        7 => controls(app, ui, p),
        8 => {
            let i = &mut b.interface;
            row(ui, p, "Theme", "", |ui| {
                widgets::combo(ui, "theme", &mut i.theme, &[("nightswim", "Nightswim"), ("cutting-room", "Cutting Room"), ("oled", "OLED black"), ("high-contrast", "High contrast")]);
            });
            row(ui, p, "Light or dark", "", |ui| {
                widgets::segmented(ui, p, &mut i.scheme, &[("dark", "Dark"), ("light", "Light")]);
            });
            row(ui, p, "Accent", "", |ui| {
                widgets::combo(ui, "accent", &mut i.accent, &[("", "Theme default"), ("coral", "Coral"), ("lilac", "Lilac"), ("sand", "Sand"), ("sky", "Sky")]);
            });
            row(ui, p, "Interface scale", "", |ui| {
                ui.add(egui::Slider::new(&mut i.ui_scale, 0.8..=1.6));
            });
            row(ui, p, "Large UI", "44 px targets everywhere.", |ui| {
                widgets::switch(ui, p, &mut i.large_ui, "Large UI");
            });
            row(ui, p, "Reduce transparency", "", |ui| {
                widgets::switch(ui, p, &mut i.reduce_transparency, "Reduce transparency");
            });
            row(ui, p, "Reduce motion", "", |ui| {
                widgets::switch(ui, p, &mut i.reduce_motion, "Reduce motion");
            });
            row(ui, p, "Hide controls after", "", |ui| {
                ui.add(egui::Slider::new(&mut i.hide_delay_ms, 800..=8000).suffix(" ms"));
            });
            row(ui, p, "On-screen messages last", "", |ui| {
                ui.add(egui::Slider::new(&mut i.osd_ms, 400..=5000).suffix(" ms"));
            });
            row(ui, p, "FPS overlay", "Press F to cycle.", |ui| {
                ui.add(egui::Slider::new(&mut i.stats_level, 0..=3));
            });
            row(ui, p, "Show \"ends at\" clock", "", |ui| {
                widgets::switch(ui, p, &mut i.show_ends_at, "Ends at");
            });
        }
        9 => {
            let s = &mut b.streaming;
            row(ui, p, "Play links from video sites (yt-dlp)", "", |ui| {
                widgets::switch(ui, p, &mut s.ytdl, "yt-dlp");
            });
            row(ui, p, "yt-dlp path", "Empty = the Modules copy, then your PATH.", |ui| {
                ui.text_edit_singleline(&mut s.ytdl_path);
            });
            row(ui, p, "Maximum resolution", "0 = best available.", |ui| {
                ui.add(egui::DragValue::new(&mut s.max_height).range(0..=4320).suffix(" p"));
            });
            row(ui, p, "Preferred codec", "", |ui| {
                widgets::combo(ui, "codec", &mut s.prefer_codec, &[("any", "Any"), ("av1", "AV1"), ("vp9", "VP9"), ("h264", "H.264")]);
            });
            row(ui, p, "Cookies from browser", "firefox, chrome, edge, safari... for sites that need a login.", |ui| {
                ui.text_edit_singleline(&mut s.cookies_from_browser);
            });
            row(ui, p, "cookies.txt file", "", |ui| {
                ui.text_edit_singleline(&mut s.cookies_file);
            });
            row(ui, p, "Cache size", "", |ui| {
                ui.add(egui::Slider::new(&mut s.cache_mb, 50..=4000).suffix(" MB"));
            });
            row(ui, p, "Allowed protocols", "Links using anything else are refused.", |ui| {
                ui.text_edit_singleline(&mut s.allowed_protocols);
            });
        }
        10 => {
            widgets::muted(ui, p, "The first enabled profile whose conditions all match applies on top of your settings. Values are TOML.");
            let mut remove = None;
            for (idx, pr) in b.profiles.iter_mut().enumerate() {
                egui::CollapsingHeader::new(RichText::new(&pr.name).family(theme::bold())).id_salt(("prof", idx)).show(ui, |ui| {
                    ui.horizontal(|ui| {
                        ui.label("Name");
                        ui.text_edit_singleline(&mut pr.name);
                        ui.checkbox(&mut pr.enabled, "Enabled");
                    });
                    ui.horizontal(|ui| {
                        ui.label("Path contains");
                        ui.text_edit_singleline(&mut pr.when_path_contains);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Name matches (regex)");
                        ui.text_edit_singleline(&mut pr.when_name_matches);
                    });
                    ui.horizontal(|ui| {
                        ui.label("Height below");
                        ui.add(egui::DragValue::new(&mut pr.when_height_below).range(0..=4320));
                        ui.label("fps below");
                        ui.add(egui::DragValue::new(&mut pr.when_fps_below).range(0.0..=240.0));
                    });
                    ui.horizontal(|ui| {
                        ui.checkbox(&mut pr.when_stream, "Streams");
                        ui.checkbox(&mut pr.when_hdr, "HDR");
                        ui.checkbox(&mut pr.when_on_battery, "On battery");
                    });
                    ui.label("Settings (section.key = value)");
                    let mut text = pr.set.iter().map(|(k, v)| format!("{k} = {v}")).collect::<Vec<_>>().join("\n");
                    if ui.add(egui::TextEdit::multiline(&mut text).code_editor().desired_rows(3)).changed() {
                        pr.set = text.lines().filter_map(|l| l.split_once('=').map(|(k, v)| (k.trim().to_string(), v.trim().to_string()))).collect();
                    }
                    if ui.button("Delete profile").clicked() {
                        remove = Some(idx);
                    }
                });
            }
            if let Some(i) = remove {
                b.profiles.remove(i);
            }
            if ui.button("Add profile").clicked() {
                b.profiles.push(crate::config::Profile { name: "New profile".into(), ..Default::default() });
            }
            ui.label(RichText::new(format!("Active now: {}", app.profile.clone().unwrap_or_else(|| "none".into()))).color(p.accent));
        }
        11 => modules(app, ui, p),
        12 => {
            row(ui, p, "GPU", "", |ui| {
                ui.label(widgets::mono(&app.caps.gpu_name));
            });
            row(ui, p, "Hardware tier", "Picks defaults for upscaling and frame generation.", |ui| {
                ui.label(RichText::new(app.caps.gpu.label()).color(p.accent));
            });
            row(ui, p, "VapourSynth (T1/T2 live)", "", |ui| {
                ui.label(if app.caps.vapoursynth { "Found" } else { "Not found" });
            });
            row(ui, p, "Decoder in use", "", |ui| {
                ui.label(widgets::mono(if app.player.st.hwdec.is_empty() { "—".to_string() } else { app.player.st.hwdec.clone() }));
            });
            if let Some((maj, min)) = app.player.mpv.as_ref().map(|m| m.api_version()) {
                row(ui, p, "libmpv client API", "", |ui| {
                    ui.label(widgets::mono(format!("{maj}.{min}")));
                });
            }
            if ui.button("Re-detect").clicked() {
                app.caps.vapoursynth = crate::modules::vapoursynth_available();
                app.refresh_plans(false);
            }
        }
        _ => advanced(app, ui, p),
    }
}

fn controls(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    widgets::muted(ui, p, "Click a key to rebind it, then press the new key. Every command also works from the palette (Ctrl+Shift+P), the CLI and IPC.");
    let conflicts = crate::commands::conflicts(&app.keymap);
    if !conflicts.is_empty() {
        ui.label(RichText::new(format!("Keys bound twice: {}", conflicts.join(", "))).color(p.warn));
    }
    if let Some(c) = &app.ui.key_capture {
        ui.label(RichText::new(format!("Press a key for \"{c}\" (Esc cancels)…")).color(p.accent));
    }
    let mut unbind = None;
    egui::Grid::new("keys").striped(true).num_columns(3).show(ui, |ui| {
        for (k, c) in app.keymap.clone() {
            ui.label(crate::commands::title_of(&c).unwrap_or(&c));
            if ui.button(widgets::mono(&k)).clicked() {
                app.ui.key_capture = Some(c.clone());
                app.base.keys.insert(k.clone(), String::new());
            }
            if ui.small_button("Unbind").clicked() {
                unbind = Some(k.clone());
            }
            ui.end_row();
        }
    });
    if let Some(k) = unbind {
        app.base.keys.insert(k, String::new());
    }
    ui.horizontal(|ui| {
        ui.add(egui::TextEdit::singleline(&mut app.ui.new_key).hint_text("Key, e.g. Ctrl+Shift+F").desired_width(160.0));
        ui.add(egui::TextEdit::singleline(&mut app.ui.new_cmd).hint_text("Command, e.g. set speed 1.5").desired_width(220.0));
        if ui.button("Add").clicked() && !app.ui.new_key.is_empty() && !app.ui.new_cmd.is_empty() {
            app.base.keys.insert(app.ui.new_key.clone(), app.ui.new_cmd.clone());
            app.ui.new_key.clear();
            app.ui.new_cmd.clear();
        }
    });
    if ui.button("Reset all keys to default").clicked() {
        app.base.keys.clear();
    }
}

fn modules(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    widgets::muted(ui, p, "Optional parts downloaded on demand. Everything works offline once installed. Checksums are verified when the project publishes them.");
    let catalog = crate::modules::catalog();
    for m in catalog {
        egui::Frame::new().fill(p.raised).corner_radius(12).inner_margin(12).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.horizontal(|ui| {
                ui.label(RichText::new(m.name).family(theme::bold()).size(15.0));
                let st = app.modules.state(&m);
                let job = app.modules.jobs.lock().unwrap().iter().find(|j| j.id == m.id).map(|j| (j.progress.fraction(), j.status.lock().unwrap().clone(), j.done.lock().unwrap().clone()));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| match (&st, &job) {
                    (_, Some((f, s, None))) => {
                        ui.add(egui::ProgressBar::new(*f).desired_width(160.0).text(s.clone()));
                    }
                    (ModState::Installed { bytes, .. }, _) => {
                        if ui.button("Remove").clicked() {
                            let _ = app.modules.remove(&m);
                        }
                        if !m.sources.is_empty() && ui.button("Update").clicked() {
                            let c = app.ctx.clone();
                            app.modules.install(m.clone(), move || c.request_repaint());
                        }
                        widgets::chip(ui, p, &format!("Installed · {}", crate::util::fmt_bytes(*bytes)), p.ok);
                    }
                    (ModState::System(path), _) => {
                        widgets::chip(ui, p, &format!("On your system: {}", path.display()), p.ok);
                    }
                    (ModState::NotInstalled, _) => {
                        if m.sources.is_empty() {
                            widgets::chip(ui, p, "Install manually", p.muted);
                        } else if widgets::primary(ui, p, "Install").clicked() {
                            let c = app.ctx.clone();
                            app.modules.install(m.clone(), move || c.request_repaint());
                        }
                    }
                });
                if let Some((_, _, Some(Err(e)))) = &job {
                    ui.label(RichText::new(e).color(p.bad));
                }
            });
            ui.label(RichText::new(m.about).color(p.muted).size(12.5));
            if let Some(how) = m.manual {
                ui.label(widgets::mono(how).size(11.5));
            }
            ui.label(RichText::new(format!("Licence: {}", m.licence)).size(11.0).color(p.muted));
        });
        ui.add_space(6.0);
    }
    if ui.button("Re-check after installing").clicked() {
        app.caps.vapoursynth = crate::modules::vapoursynth_available();
        app.refresh_plans(false);
    }
}

fn advanced(app: &mut App, ui: &mut egui::Ui, p: &Palette) {
    row(ui, p, "JSON IPC", &format!("Local socket {} (restart to apply).", crate::ipc::NAME), |ui| {
        widgets::switch(ui, p, &mut app.base.advanced.ipc, "IPC");
    });
    row(ui, p, "Log FPS and drops to CSV", "Written to the logs folder for each file.", |ui| {
        widgets::switch(ui, p, &mut app.base.advanced.stats_csv, "CSV stats");
    });
    row(ui, p, "Log level", "", |ui| {
        widgets::combo(ui, "loglvl", &mut app.base.advanced.log_level, &[("info", "Normal"), ("debug", "Detailed")]);
    });
    row(ui, p, "Data folder", if app.paths.portable { "Portable mode: next to Xen." } else { "Put an empty file named portable next to Xen for portable mode." }, |ui| {
        if ui.button("Open").clicked() {
            crate::util::open_external(&app.paths.root.display().to_string());
        }
    });
    ui.label(RichText::new("Config file (xen.toml)").family(theme::bold()));
    if !app.ui.raw_error.is_empty() {
        ui.label(RichText::new(&app.ui.raw_error).color(p.bad));
    }
    ui.add(egui::TextEdit::multiline(&mut app.ui.raw_config).code_editor().desired_rows(18).desired_width(f32::INFINITY));
    ui.horizontal(|ui| {
        if widgets::primary(ui, p, "Apply").clicked() {
            match crate::config::parse_settings(&app.ui.raw_config) {
                Ok(s) => {
                    app.base = s;
                    app.save_settings();
                    app.show_osd("Settings applied");
                }
                Err(e) => app.ui.raw_error = e,
            }
        }
        if ui.button("Reload from disk").clicked() {
            app.ui.raw_config = std::fs::read_to_string(&app.paths.config).unwrap_or_default();
        }
        if ui.button("Reset everything").clicked() {
            app.base = crate::config::Settings::default();
            app.save_settings();
        }
    });
}
