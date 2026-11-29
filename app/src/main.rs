//! Xen: a fast, keyboard-friendly video player.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod app;
mod commands;
mod config;
mod db;
mod enhance;
mod hash;
mod ipc;
mod logging;
mod modules;
mod mpv;
mod net;
mod player;
mod power;
mod profiles;
mod series;
mod subs;
mod tools;
mod ui;
mod updater;
mod util;
mod xen;

use app::Launch;

const HELP: &str = "Xen — video player

Usage: xen [options] [file|folder|url ...]

  --start=TIME          Start at TIME (1:23:45, 83m, seconds)
  --profile=NAME        Apply a profile (Anime, Movies, Low Power, Streaming, ...)
  --fullscreen          Start in full screen
  --portable            Keep settings next to the executable
  --safe-mode           Start with hardware decoding, shaders and frame generation off
  --new-window          Don't hand files to a running Xen
  --append              Add files to the running Xen's playlist
  --xen-host            Open the 'Start a party' dialog
  --xen-join=CODE       Join a watch party
  --<mpv-option>=VALUE  Any mpv option, e.g. --sub-delay=-0.2 --volume=70
  --version, --help

Exit codes: 0 ok, 1 error, 2 bad arguments.";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    // Updater helper modes run without a window.
    if args.first().map(String::as_str) == Some("--apply-update") {
        std::process::exit(match updater::apply(&args[1..]) {
            Ok(()) => 0,
            Err(e) => {
                eprintln!("update failed: {e}");
                1
            }
        });
    }
    if args.first().map(String::as_str) == Some("--rollback") {
        std::process::exit(if updater::rollback(&args[1..]).is_ok() { 0 } else { 1 });
    }

    let mut launch = Launch { open: vec![], start: None, profile: None, fullscreen: false, portable: false, safe_mode: false, xen_join: None, xen_host: false, overrides: vec![] };
    let mut new_window = false;
    let mut append = false;
    for a in &args {
        if let Some(rest) = a.strip_prefix("--") {
            let (k, v) = rest.split_once('=').map(|(k, v)| (k, Some(v))).unwrap_or((rest, None));
            match (k, v) {
                ("help", _) | ("h", _) => {
                    println!("{HELP}");
                    return;
                }
                ("version", _) => {
                    println!("xen {}", updater::CURRENT);
                    return;
                }
                ("start", Some(v)) => match util::parse_time(v) {
                    Some(t) => launch.start = Some(t),
                    None => {
                        eprintln!("--start: can't read '{v}' as a time");
                        std::process::exit(2);
                    }
                },
                ("profile", Some(v)) => launch.profile = Some(v.to_string()),
                ("fullscreen", _) | ("fs", _) => launch.fullscreen = true,
                ("portable", _) => launch.portable = true,
                ("safe-mode", _) => launch.safe_mode = true,
                ("new-window", _) => new_window = true,
                ("append", _) => append = true,
                ("xen-host", _) => launch.xen_host = true,
                ("xen-join", Some(v)) => launch.xen_join = Some(v.to_string()),
                (k, Some(v)) => launch.overrides.push((k.to_string(), v.to_string())),
                (k, None) => launch.overrides.push((k.to_string(), "yes".into())),
            }
        } else if a.starts_with("xen://") || a.starts_with("xen1-") {
            launch.xen_join = Some(a.clone());
        } else {
            let p = std::path::Path::new(a);
            launch.open.push(if p.exists() { std::fs::canonicalize(p).map(|c| c.display().to_string().trim_start_matches(r"\\?\").to_string()).unwrap_or(a.clone()) } else { a.clone() });
        }
    }

    // Single instance: hand files to the running Xen (SPEC §4).
    if !new_window && !launch.open.is_empty() && ipc::send_to_running(&launch.open, if append { "append" } else { "replace" }) {
        return;
    }

    let icon = image_icon();
    let mut viewport = egui::ViewportBuilder::default()
        .with_title("Xen")
        .with_app_id("xen")
        .with_inner_size([1280.0, 760.0])
        .with_min_inner_size([480.0, 300.0])
        .with_drag_and_drop(true);
    if let Some(i) = icon {
        viewport = viewport.with_icon(std::sync::Arc::new(i));
    }
    let options = eframe::NativeOptions {
        viewport,
        renderer: eframe::Renderer::Glow,
        multisampling: 0,
        depth_buffer: 0,
        stencil_buffer: 0,
        ..Default::default()
    };
    let r = eframe::run_native("Xen", options, Box::new(move |cc| Ok(Box::new(app::App::new(cc, launch)))));
    if let Err(e) = r {
        eprintln!("Xen couldn't open a window: {e}. Try updating your graphics driver, or run with --safe-mode.");
        std::process::exit(1);
    }
}

fn image_icon() -> Option<egui::IconData> {
    let bytes = include_bytes!("../assets/icon-256.png");
    let img = image::load_from_memory(bytes).ok()?.into_rgba8();
    let (w, h) = img.dimensions();
    Some(egui::IconData { rgba: img.into_raw(), width: w, height: h })
}
