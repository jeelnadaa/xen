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
| Commands + keymap (rebindable, conflicts, capture), command palette | §11 | ✅ | `commands.rs`, `ui/dialogs.rs` |
| JSON IPC + single instance | §12 | ✅ | `ipc.rs`, `docs/IPC.md` |
| Offline tools: soft embed, burn-in, FFmpeg/RIFE interpolation, Real-ESRGAN, Whisper | §7, §8, §9 | ✅ | `tools.rs` (needs the modules installed) |
| Player core: libmpv render to texture, hwdec fallback notice, stats, A-B loop, chapters, screenshots, PiP, always-on-top | §4 | ✅ | `player.rs`, `ui/stage.rs` |
| UI: home, floating island, seek bar (chapters, A-B, party faces), dock, 14-group settings, dialogs, FPS overlay levels with pacing graph | design, §9.4, §15 | ✅ | tested on Windows with the released libmpv: 24 fps clip plays at 24 fps with 0 drops, D3D11 hardware decoding, T0 Blend to 165 Hz, T3 CPU capped at 60 fps, upscaling presets, series next-episode, portable mode and IPC verified |
| CLI flags, exit codes, portable mode, safe mode | §12 | ✅ | `main.rs` |
| CI with Rust/tool caching; release on meaningful push; packages for Windows (Inno Setup + zip), macOS (dmg + app.zip, arm64 + x64), Linux (AppImage, tar.gz, deb, rpm) | §21 | ✅ | `.github/workflows/`, `packaging/`; first run happens on push |
| BUILD.md, README, CHANGELOG, CONFIG, IPC docs | §21 | ✅ | |

## Releases
- v0.1.0: first build of all packages (had a stutter bug: video filters re-applied every frame).
- v0.1.1: fixes the stutter, non-blocking rendering, CPU interpolation capped at 60 fps.

## Not verified yet
- macOS and Linux packages were built by CI but not run on a real Mac or Linux desktop.
- T1 Motion flow and T2 RIFE need VapourSynth plus plugins, which weren't installed on the test machine (the fallback to Blend with a notice was verified by unit tests).
- Watch parties across two real machines (verified over loopback in tests).
- The in-app updater installing a real newer release (first chance: when v0.1.1 is out, a v0.1.0 install should offer it).

## Not done yet (honest list)

| Item | Spec | Why / next step |
|---|---|---|
| Seek-bar thumbnails | §4 | Needs a second background mpv instance; planned |
| Online subtitle search inside the app | §7 | Opens OpenSubtitles in the browser for now (hash included); API client planned |
| Party streaming mode (host serves video) and web guest | §22.3 | Sync-only mode is done; streaming needs an HTTP range server + transcoding |
| STUN hole punching and participant relay | §22.6 | LAN + UPnP + tunnels work; hole punching planned |
| Audio-fingerprint intro detection, VAD auto-sync | §4, §7 | Chapter-based skip works; fingerprinting planned |
| SMTC / MPRIS / Now Playing, gamepad input | §12, §11 | Planned |
| Lua/JS scripting | §12 | IPC covers automation for now |
| Code signing / notarization | §21 | Needs paid certificates (owner action) |
| Windows exe icon resource | — | Window and installer have the icon; exe resource planned |
| Localization | §11 | English only |
