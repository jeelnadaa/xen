# Building Xen from source

Xen is a Rust app. libmpv is **loaded at runtime**, so you can build without mpv headers; you need libmpv only to play video.

## Toolchain

- Rust stable (1.85 or newer): https://rustup.rs
- Git

## Windows 10/11

1. Install Rust with the MSVC toolchain (Visual Studio Build Tools, "Desktop development with C++").
2. Build:
   ```
   cargo build --release --manifest-path app/Cargo.toml
   ```
3. Get libmpv: download `mpv-dev-x86_64-*.7z` from https://github.com/shinchiro/mpv-winbuild-cmake/releases and put `libmpv-2.dll` next to `app/target/release/xen.exe`.
4. Installer (optional): install Inno Setup 6, copy `xen.exe`, `libmpv-2.dll` and `LICENSE` into `dist\xen`, then
   ```
   iscc /DAppVersion=0.1.0 /DSourceDir=%CD%\dist\xen packaging\windows\xen.iss
   ```

## macOS 12+

```
xcode-select --install
brew install mpv
cargo build --release --manifest-path app/Cargo.toml
```
Run `app/target/release/xen`; it finds Homebrew's libmpv. To make `Xen.app`, follow the "Build and package (macOS)" step in `.github/workflows/release.yml` (it bundles libmpv with dylibbundler and ad-hoc signs the app).

## Linux

Install build and runtime packages:

| Distro | Command |
|---|---|
| Debian / Ubuntu | `sudo apt install build-essential pkg-config libgtk-3-dev libxkbcommon-dev libwayland-dev libmpv-dev` |
| Fedora | `sudo dnf install gcc pkgconf gtk3-devel libxkbcommon-devel wayland-devel mpv-libs-devel` |
| Arch | `sudo pacman -S base-devel gtk3 libxkbcommon wayland mpv` |

```
cargo build --release --manifest-path app/Cargo.toml
./app/target/release/xen
```
AppImage, deb and rpm are produced by the Linux job in `release.yml` (linuxdeploy + nfpm).

## Tests

```
cargo test --manifest-path app/Cargo.toml
```
Covers the filename/series parser, natural sort, subtitle parsing and two-point sync (drift, ASS tag scaling, encodings), resume database, hashing, settings and profiles, the upscaling/frame-generation planner and step-down, the updater's asset choice, and an encrypted host/guest party over loopback.

## Optional runtime parts

Settings › Modules downloads shader packs, FFmpeg (Windows), yt-dlp, RIFE and Real-ESRGAN (offline) and Whisper. Live T1/T2 frame generation needs VapourSynth with the MVTools and RIFE plugins (`vsrepo install mvtools rife` on Windows).

## Useful flags

`xen --help` lists them: `--start=`, `--profile=`, `--fullscreen`, `--portable`, `--safe-mode`, `--xen-join=CODE`, and any mpv option as `--name=value`. Logs: Help › Logs, or the `logs` folder in the data directory.
