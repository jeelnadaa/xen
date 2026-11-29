# Xen implementation progress

Tracks the app against `SPEC.md`. Status: ✅ done · 🟡 partial · ⬜ not started · ⛔ out of reach for now (reason given).

| Area | Spec | Status | Notes |
|---|---|---|---|
| Landing page | — | ✅ | `landing/`, Nightswim design, live GitHub downloads, Cloudflare Pages |
| libmpv binding (runtime-loaded) | §4 | ✅ | `app/src/mpv.rs`, client + OpenGL render API, libmpv 1.x/2.x |
| Filename parser, natural sort, series detection, gap markers | §5 | ✅ | `series.rs`, unit-tested |
| Resume, history, per-series memory, playlists (SQLite WAL) | §6, §16 | ✅ | `db.rs`, unit-tested |
| Partial hash, OpenSubtitles hash, URL identity | §6 | ✅ | `hash.rs` |
| Subtitle parse/convert (SRT/ASS/VTT/TXT), encodings, two-point sync | §7 | ✅ | `subs.rs`, drift + ASS tag scaling tested |
| Settings (TOML, hot reload, line errors), portable mode | §12, §15 | ✅ | `config.rs` |
| Profiles with auto-apply conditions | §11 | ✅ | `profiles.rs` |
| Upscaling presets + fallbacks | §8 | ✅ | `enhance.rs` |
| Frame generation T0–T3 + step-down | §9 | ✅ | `enhance.rs` (planning); wiring in player |
| Module manager (shaders, FFmpeg, yt-dlp, RIFE, Real-ESRGAN, Whisper) | §3 | ✅ | `modules.rs`, `net.rs` |
| Auto-updater (GitHub Releases, SHA-256, install-after-exit, rollback) | §21 | ✅ | `updater.rs`, tested |
| Xen parties (Noise-encrypted, clock sync, drift, chat, UPnP) | §22 | ✅ | `xen.rs`, loopback test; streaming mode not done |
| Commands + keymap, IPC/single instance, offline tools | §11, §12 | 🟡 | written (`commands.rs`, `ipc.rs`, `tools.rs`), not compiled yet |
| Player core + UI (app.rs, ui/*) | §4, design | 🟡 | `player.rs`, `app.rs`, `ui/{mod,stage,theme,icons,widgets}.rs` written; **missing `ui/dock.rs`, `ui/settings.rs`, `ui/dialogs.rs`, real `main.rs` (CLI + `--apply-update`), then first compile** |
| CI: cached build workflow, packaging (Inno Setup, dmg, AppImage, deb/rpm), release-on-meaningful-push | §21 | ⬜ | next |
| BUILD.md, README, CHANGELOG | §21 | ⬜ | next |
| Push to github.com/jeelnadaa/xen | — | ⬜ | after CI exists |
