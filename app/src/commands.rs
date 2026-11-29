//! Every action is a named command (SPEC §11): bindable to any key, reachable from the command palette,
//! the CLI and the JSON IPC. Commands are plain strings like `seek 10`, `cycle sub`, `set speed 1.5`.

/// Palette entries: (command, title, group). Shortcuts are looked up from the keymap.
pub const PALETTE: &[(&str, &str, &str)] = &[
    ("open-file", "Open file…", "File"),
    ("open-folder", "Open folder…", "File"),
    ("open-url", "Open link…", "File"),
    ("open-subtitle", "Load subtitle file…", "Subtitles"),
    ("save-playlist", "Save playlist…", "Playlist"),
    ("load-playlist", "Load playlist…", "Playlist"),
    ("toggle-pause", "Play / pause", "Playback"),
    ("stop", "Stop", "Playback"),
    ("seek 5", "Forward 5 seconds", "Playback"),
    ("seek -5", "Back 5 seconds", "Playback"),
    ("seek 60", "Forward 1 minute", "Playback"),
    ("seek -60", "Back 1 minute", "Playback"),
    ("frame-step", "Next frame", "Playback"),
    ("frame-back-step", "Previous frame", "Playback"),
    ("goto-time", "Go to time…", "Playback"),
    ("playlist-next", "Next item", "Playback"),
    ("playlist-prev", "Previous item", "Playback"),
    ("add chapter 1", "Next chapter", "Playback"),
    ("add chapter -1", "Previous chapter", "Playback"),
    ("ab-loop", "Set / clear A-B loop", "Playback"),
    ("cycle-values loop-file inf no", "Loop this file", "Playback"),
    ("add speed 0.1", "Faster", "Playback"),
    ("add speed -0.1", "Slower", "Playback"),
    ("set speed 1", "Normal speed", "Playback"),
    ("skip-intro", "Skip intro or credits", "Playback"),
    ("sleep-after-this", "Stop after this episode", "Playback"),
    ("add volume 5", "Volume up", "Audio"),
    ("add volume -5", "Volume down", "Audio"),
    ("cycle mute", "Mute", "Audio"),
    ("cycle audio", "Next audio track", "Audio"),
    ("add audio-delay 0.1", "Audio delay +100 ms", "Audio"),
    ("add audio-delay -0.1", "Audio delay −100 ms", "Audio"),
    ("cycle-values af loudnorm=I=-20 ''", "Night mode (normalize loudness)", "Audio"),
    ("cycle sub", "Next subtitle track", "Subtitles"),
    ("cycle secondary-sid", "Second subtitle track", "Subtitles"),
    ("cycle sub-visibility", "Show / hide subtitles", "Subtitles"),
    ("sub-delay +", "Subtitles later", "Subtitles"),
    ("sub-delay -", "Subtitles earlier", "Subtitles"),
    ("sub-delay 0", "Reset subtitle delay", "Subtitles"),
    ("sub-seek -1", "Previous subtitle line", "Subtitles"),
    ("sub-seek 1", "Next subtitle line", "Subtitles"),
    ("sync-mode", "Two-point subtitle sync…", "Subtitles"),
    ("subtitle-search", "Search subtitles online…", "Subtitles"),
    ("subtitle-tools", "Convert or embed subtitles…", "Subtitles"),
    ("toggle-fullscreen", "Full screen", "Video"),
    ("toggle-ontop", "Always on top", "Video"),
    ("toggle-pip", "Picture in picture", "Video"),
    ("screenshot", "Screenshot", "Video"),
    ("screenshot-clean", "Screenshot without subtitles", "Video"),
    ("cycle-values video-aspect-override 16:9 4:3 2.35:1 -1", "Cycle aspect ratio", "Video"),
    ("cycle-values video-rotate 90 180 270 0", "Rotate", "Video"),
    ("cycle deinterlace", "Deinterlace", "Video"),
    ("cycle deband", "Deband", "Video"),
    ("compare-hold", "Compare: processing off while held", "Picture"),
    ("upscale off", "Upscaling: Off", "Picture"),
    ("upscale light", "Upscaling: Light (FSR)", "Picture"),
    ("upscale balanced", "Upscaling: Balanced (FSRCNNX)", "Picture"),
    ("upscale anime", "Upscaling: Anime (Anime4K)", "Picture"),
    ("upscale quality", "Upscaling: High quality (RAVU)", "Picture"),
    ("upscale nnedi3", "Upscaling: NNEDI3", "Picture"),
    ("upscale pixel", "Upscaling: Pixel art", "Picture"),
    ("framegen toggle", "Frame generation on / off", "Picture"),
    ("framegen blend", "Frame generation: T0 Blend", "Picture"),
    ("framegen flow", "Frame generation: T1 Motion flow", "Picture"),
    ("framegen rife", "Frame generation: T2 RIFE", "Picture"),
    ("framegen cpu", "Frame generation: T3 CPU", "Picture"),
    ("framegen auto", "Frame generation: Auto", "Picture"),
    ("offline-interpolate", "Render a smoothed copy (offline)…", "Picture"),
    ("offline-upscale", "Upscale to a new file with Real-ESRGAN…", "Picture"),
    ("stats", "Cycle FPS and performance overlay", "View"),
    ("info", "Video info", "View"),
    ("hide-all", "Hide everything", "View"),
    ("toggle-dock playlist", "Playlist panel", "View"),
    ("toggle-dock party", "Party panel", "View"),
    ("toggle-dock subtitles", "Subtitles panel", "View"),
    ("palette", "Command palette", "View"),
    ("settings", "Settings", "View"),
    ("history", "History", "View"),
    ("copy-time", "Copy current timestamp", "Tools"),
    ("copy-path", "Copy file path", "Tools"),
    ("show-in-folder", "Show in folder", "Tools"),
    ("party-start", "Start a party…", "Xen"),
    ("party-join", "Join a party…", "Xen"),
    ("party-copy-invite", "Copy party invite", "Xen"),
    ("party-leave", "Leave or end the party", "Xen"),
    ("check-updates", "Check for updates", "Help"),
    ("logs", "Show logs", "Help"),
    ("about", "About Xen", "Help"),
    ("quit", "Quit", "File"),
];

pub fn title_of(cmd: &str) -> Option<&'static str> {
    PALETTE.iter().find(|(c, _, _)| *c == cmd).map(|(_, t, _)| *t)
}

/// Default keymap. Users override any entry in `[keys]` of xen.toml; an empty value unbinds.
pub const DEFAULT_KEYS: &[(&str, &str)] = &[
    ("Space", "toggle-pause"),
    ("K", "toggle-pause"),
    ("Right", "seek 5"),
    ("Left", "seek -5"),
    ("Shift+Right", "seek 1"),
    ("Shift+Left", "seek -1"),
    ("L", "seek 10"),
    ("J", "seek -10"),
    ("Up", "add volume 5"),
    ("Down", "add volume -5"),
    ("PageUp", "add chapter 1"),
    ("PageDown", "add chapter -1"),
    ("Ctrl+Right", "seek 60"),
    ("Ctrl+Left", "seek -60"),
    ("Period", "frame-step"),
    ("Comma", "frame-back-step"),
    ("N", "playlist-next"),
    ("Shift+N", "playlist-prev"),
    ("M", "cycle mute"),
    ("F", "stats"),
    ("Enter", "toggle-fullscreen"),
    ("F11", "toggle-fullscreen"),
    ("Escape", "escape"),
    ("I", "info"),
    ("S", "screenshot"),
    ("Shift+S", "screenshot-clean"),
    ("V", "cycle sub-visibility"),
    ("C", "cycle sub"),
    ("Shift+C", "cycle secondary-sid"),
    ("A", "cycle audio"),
    ("Z", "sub-delay -"),
    ("X", "sub-delay +"),
    ("Shift+Z", "sub-seek -1"),
    ("Shift+X", "sub-seek 1"),
    ("OpenBracket", "add speed -0.1"),
    ("CloseBracket", "add speed 0.1"),
    ("Backspace", "set speed 1"),
    ("G", "goto-time"),
    ("T", "toggle-ontop"),
    ("P", "toggle-pip"),
    ("H", "hide-all"),
    ("B", "compare-hold"),
    ("U", "framegen toggle"),
    ("Y", "sync-mode"),
    ("Ctrl+O", "open-file"),
    ("Ctrl+V", "open-clipboard"),
    ("Ctrl+L", "open-url"),
    ("Ctrl+Shift+P", "palette"),
    ("Ctrl+Comma", "settings"),
    ("Ctrl+H", "history"),
    ("Ctrl+Q", "quit"),
    ("Ctrl+Shift+C", "copy-time"),
    ("Ctrl+E", "toggle-dock playlist"),
    ("Ctrl+Shift+X", "toggle-dock party"),
    ("Ctrl+K", "party-copy-invite"),
    ("Ctrl+Shift+S", "toggle-dock subtitles"),
    ("0", "seek-percent 0"),
    ("1", "seek-percent 10"),
    ("2", "seek-percent 20"),
    ("3", "seek-percent 30"),
    ("4", "seek-percent 40"),
    ("5", "seek-percent 50"),
    ("6", "seek-percent 60"),
    ("7", "seek-percent 70"),
    ("8", "seek-percent 80"),
    ("9", "seek-percent 90"),
];

/// Effective keymap: defaults overridden by the user's `[keys]`.
pub fn keymap(user: &std::collections::BTreeMap<String, String>) -> Vec<(String, String)> {
    let mut map: Vec<(String, String)> = DEFAULT_KEYS.iter().map(|(k, c)| (k.to_string(), c.to_string())).collect();
    for (k, c) in user {
        map.retain(|(mk, _)| !mk.eq_ignore_ascii_case(k));
        if !c.trim().is_empty() {
            map.push((k.clone(), c.clone()));
        }
    }
    map
}

pub fn shortcut_for(map: &[(String, String)], cmd: &str) -> Option<String> {
    map.iter().find(|(_, c)| c == cmd).map(|(k, _)| k.replace("OpenBracket", "[").replace("CloseBracket", "]").replace("Period", ".").replace("Comma", ","))
}

/// Keys bound to more than one command.
pub fn conflicts(map: &[(String, String)]) -> Vec<String> {
    let mut seen = std::collections::HashMap::new();
    let mut out = vec![];
    for (k, _) in map {
        let n = seen.entry(k.to_lowercase()).or_insert(0);
        *n += 1;
        if *n == 2 {
            out.push(k.clone());
        }
    }
    out
}

/// Split a command line into words, honouring single and double quotes.
pub fn split_words(s: &str) -> Vec<String> {
    let mut out = vec![];
    let mut cur = String::new();
    let mut quote: Option<char> = None;
    let mut any = false;
    for c in s.chars() {
        match (quote, c) {
            (Some(q), c) if c == q => quote = None,
            (Some(_), c) => cur.push(c),
            (None, '"') | (None, '\'') => {
                quote = Some(c);
                any = true;
            }
            (None, c) if c.is_whitespace() => {
                if !cur.is_empty() || any {
                    out.push(std::mem::take(&mut cur));
                    any = false;
                }
            }
            (None, c) => cur.push(c),
        }
    }
    if !cur.is_empty() || any {
        out.push(cur);
    }
    out
}

/// Turn an egui key event into our key name (`Ctrl+Shift+P`).
pub fn key_name(key: egui::Key, m: egui::Modifiers) -> String {
    let mut s = String::new();
    if m.ctrl || m.command {
        s.push_str("Ctrl+");
    }
    if m.alt {
        s.push_str("Alt+");
    }
    if m.shift {
        s.push_str("Shift+");
    }
    s.push_str(key.name());
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn words() {
        assert_eq!(split_words("set speed 1.5"), vec!["set", "speed", "1.5"]);
        assert_eq!(split_words("cycle-values af loudnorm=I=-20 ''"), vec!["cycle-values", "af", "loudnorm=I=-20", ""]);
        assert_eq!(split_words("show-text \"hello world\""), vec!["show-text", "hello world"]);
    }

    #[test]
    fn overrides_and_conflicts() {
        let mut user = std::collections::BTreeMap::new();
        user.insert("Space".to_string(), "screenshot".to_string());
        user.insert("K".to_string(), String::new());
        let m = keymap(&user);
        assert_eq!(m.iter().find(|(k, _)| k == "Space").unwrap().1, "screenshot");
        assert!(m.iter().all(|(k, _)| k != "K"));
        assert!(conflicts(&m).is_empty());
        let mut dup = m.clone();
        dup.push(("Space".into(), "stop".into()));
        assert_eq!(conflicts(&dup), vec!["Space"]);
    }
}
