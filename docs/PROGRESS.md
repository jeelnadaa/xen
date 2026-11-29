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
| Player core, UI, auto-update, Xen parties, CI | — | ⬜ | in progress |
