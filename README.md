# Xen

A fast, keyboard-friendly video player for **Windows, macOS and Linux**, built on mpv.

- **Frame generation, four ways:** T0 Blend (any GPU), T1 Motion flow (MVTools via VapourSynth), T2 RIFE AI (Vulkan via VapourSynth), T3 CPU (FFmpeg minterpolate). Match-display or fixed 2–8×, flow scale, scene-cut detection, animation mode, pause on battery, and automatic step-down when frames drop. Offline smoothing with FFmpeg or RIFE for weaker machines.
- **Upscaling, many ways:** built-in scalers (Spline36, Lanczos, EWA Lanczos, Mitchell, nearest...), shader presets (AMD FSR 1.0, CAS, NVIDIA Image Scaling, FSRCNNX, RAVU, NNEDI3, SSimSuperRes, Anime4K), your own `.glsl` chain, and offline Real-ESRGAN.
- **Series-aware:** open one episode, get the season in order (with gap markers); resume survives moves and renames; audio/subtitle choices carry over per series.
- **Subtitles:** dual tracks, styling, fine delay, **two-point sync** that fixes offset and frame-rate drift with undo, SRT/ASS/VTT conversion, soft embed, burn-in, Whisper speech-to-text.
- **Xen watch parties:** host from your own computer, encrypted, no account or server; clock-synced playback with drift correction, chat, reactions, wait-for-everyone.
- **Updates itself** from GitHub Releases (SHA-256 verified, rollback). deb/rpm update via your package manager.

Website: **https://xen.solarquack.in** · Downloads: [GitHub Releases](https://github.com/jeelnadaa/xen/releases)

## Repository layout

| Path | What |
|---|---|
| `app/` | The desktop app (Rust, egui + libmpv loaded at runtime) |
| `landing/` | Static landing page, deployed on Cloudflare Pages |
| `packaging/` | Windows installer, macOS bundle, Linux desktop file and deb/rpm config |
| `.github/workflows/` | CI (tests) and Release (build all platforms, publish on meaningful pushes) |
| `docs/` | Progress tracker, config and IPC reference |
| `design/` | Design sources (the app follows `design/claude-goat`) |
| `SPEC.md` | Product specification |

## Releases

Pushing to `main` releases automatically when the push is *meaningful*: a `feat:`, `fix:`, `perf:`, `refactor:` or `build:` commit that touches `app/` or `packaging/` since the last tag. `feat` bumps the minor version, the others the patch; `feat!:` or `BREAKING CHANGE` bumps major (minor while 0.x). Docs, CI and landing-page commits never release. You can also run the Release workflow by hand.

See [BUILD.md](BUILD.md) to build from source and [docs/PROGRESS.md](docs/PROGRESS.md) for what is done.

## Licence

GPL-3.0-or-later. Fonts: Mozilla Headline, Mozilla Text, Spline Sans Mono (SIL OFL 1.1).
