# Xen — Desktop Video Player Specification

Xen is a desktop video player for Windows, macOS and Linux. Open one episode, discover the season, resume across file moves and watch in sync with friends. Playback must work on a basic CPU. More capable machines can improve picture quality and motion in real time.

## 1. Purpose and Principles

**Goal:** a fast, keyboard-friendly, highly customizable video player with series-aware playback, strong subtitle tooling, GPU upscaling and frame generation, and streaming support, without becoming a media library or a bloated suite.

**Principles**

1. **Don't write a playback engine.** **Reuse a proven playback engine for decoding, color management, shaders and subtitle rendering. libmpv and FFmpeg are the obvious candidates, but the implementer decides**.
2. **GPU first, CPU always works.** Every heavy feature has a GPU path and a defined CPU fallback or a clean "unavailable" state. Nothing crashes because a GPU is missing.
3. **Small core, optional modules.** If it isn't about playing a video, it's a plugin.
4. **Never lose the user's place.** State is saved continuously and survives crashes.
5. **Everything is rebindable and scriptable.** Settings, keys, commands and profiles are all data, not code.
6. **Fail loudly and helpfully.** Clear error messages, a log viewer, and no silent failures.

**Non-goals:** music library, media server, social features (except Xen watch parties, Section 22), built-in downloader, cloud accounts, ads or telemetry (none by default; any crash reporting is opt-in).

## 2. Platforms and Weight

**Platforms:** Windows 10/11 (primary), Linux (X11 and Wayland), macOS 12+.

**Tech stack: not prescribed.** The implementer picks languages, UI toolkit, playback engine, database and packaging. Any mention of specific libraries in this spec (libmpv, FFmpeg, libplacebo, yt-dlp, SQLite and so on) is a suggestion, not a requirement.

**The one hard requirement: as light as possible.** Choose the stack that gives the smallest install size, lowest idle RAM, lowest CPU use, and fastest startup. Prefer native or near-native code over heavy runtimes (no bundled browser engine unless unavoidable). Keep dependencies few, load modules only when used, and keep the installer and portable build small. Targets are in Section 14.

**Other fixed expectations:** settings in human-readable config files, scripting via Lua or JavaScript plus a JSON IPC (Section 12), and installers for each platform plus a portable build.

**Process layout:** UI process owns the window and libmpv instance. Heavy modules (AI frame generation, Whisper, fingerprinting, muxing) run as **separate worker processes** so a crash or GPU hang in one never kills playback. Workers communicate over local IPC with a heartbeat; if a worker dies, the player falls back automatically and shows a non-blocking notice.

## 3. Architecture Overview

- **Core:** window, playback controller (wraps libmpv), playlist engine, resume/history store, subtitle manager, input/keybinding system, profile manager, command palette, settings, IPC server.
- **Modules (enable on demand, each with its own settings page and a clear on/off switch):**
  - Upscaling presets
  - Frame generation (all tiers)
  - Online subtitle search
  - Subtitle tools (sync, convert, embed)
  - Speech-to-text subtitles (Whisper)
  - Intro/outro detection (audio fingerprint)
  - Streaming resolver (yt-dlp manager)
- **Module manager:** downloads, verifies (checksum) and updates modules and models. Shows disk size of each. Works offline once installed. Modules declare their GPU/CPU requirements so the UI can grey them out with an explanation.

## 4. Core Playback

**Formats and engine:** everything FFmpeg supports. Containers (MKV, MP4, AVI, WebM, TS, MOV, OGM), ISO/DVD/Blu-ray folders where libmpv supports them, image sequences, audio-only files with cover art.

**Hardware decoding**

- Auto-select: D3D11VA / NVDEC on Windows, VAAPI / NVDEC on Linux, VideoToolbox on macOS.
- Automatic fallback to software decode on any decoder error, unsupported codec/profile (e.g. 10-bit HEVC on old GPUs) or driver failure, with a small toast: "Hardware decoding failed, using CPU."
- Settings: Auto, Always on, Off, plus a **per-codec override** (e.g. force software for a problematic codec).
- Copy-back mode available as a compatibility option (needed for some shaders and GPUs).

**Video output / rendering**

- Default: gpu-next with Vulkan (Windows/Linux) or Metal-backed path (macOS); fallback chain Vulkan, then D3D11/OpenGL, then software-safe OpenGL.
- **HDR:** passthrough to HDR displays, and tone mapping HDR to SDR (algorithms selectable: bt.2390, spline, mobius, auto), dynamic peak detection, Dolby Vision profile 5/8 handling via libplacebo where supported.
- Color management: ICC profile support, color range/matrix override, deband option, dither.
- Display sync: option to sync playback to display refresh rate (resample), plus **auto refresh-rate switching** (match 23.976, 24, 25, 50, 59.94 Hz where the OS allows).

**Controls available in-player**

- Play/pause, seek (small/medium/large steps, configurable), frame-step forward/back, speed (0.1x to 8x, pitch-corrected), A-B loop, loop file/playlist, chapter prev/next, volume with soft amplification up to 200%, mute.
- **Audio:** track selection, audio delay (+/-, ms), normalization/dynamic range compression (night mode), downmix to stereo, equalizer, audio device selection, WASAPI exclusive / ALSA / CoreAudio options, passthrough for AC3/EAC3/DTS/TrueHD.
- **Video:** aspect ratio override, crop, rotate, flip, zoom/pan with mouse, brightness/contrast/saturation/gamma/hue, deinterlace (auto), screenshot.
- **Screenshots:** with or without subtitles, PNG/JPEG/WebP, custom folder and filename template, copy to clipboard.
- **Seek bar:** thumbnail previews on hover (generated lazily and cached), chapter markers, buffered-range display for streams, time remaining/elapsed toggle.
- **Skip intro/outro:** first uses chapter titles ("Opening", "OP", "Ending", "Credits", "Preview"); optional module uses audio fingerprinting across episodes of the same series. A "Skip Intro" button appears for a few seconds, never auto-skips unless the user enables it per series.
- **Window:** always-on-top, picture-in-picture (small floating window with minimal controls), borderless fullscreen, remember window size/position per monitor, fit to video size, snap to aspect, multi-monitor aware, cursor auto-hide, drag window by video area.

**Small things that matter (included by default)**

- Seek and volume OSD (on-screen display) with configurable duration, and a toggleable stats overlay (decoder, fps, dropped frames, GPU usage, bitrate, cache).
- Double-click toggles fullscreen, single click pauses (configurable), scroll wheel configurable (volume or seek).
- Prevent screen sleep/screensaver during playback; allow sleep when paused for longer than a set time.
- "Resume where you left off" toast with a **Start over** button for 5 seconds.
- Drag-and-drop files, folders and URLs onto the window; paste URL from clipboard (Ctrl+V) to play.
- Remembers volume, mute, speed reset policy (reset speed per file by default, configurable).
- Handles unplugged audio device and display changes gracefully (auto-switch, no crash).
- Optional "sleep timer" / "stop after this episode".
- Open-with and file association registration, "Play with Xen" shell entry, and single-instance mode (opening a file adds to the running instance, configurable: replace / append / ask).

**More small things that matter**

- **Video info panel** (key `I`): file name, container, codec, resolution, fps, bitrate, color space, audio and subtitle tracks, file size. Shows briefly on file open if enabled.
- **"Ends at" clock** in the control bar and OSD (for example `-24:10 · ends 9:42 PM`).
- **Go to time** dialog (type `1:23:45` or `83m`), plus number keys `0` to `9` to jump to 0% to 90%.
- **Copy current timestamp** and **copy file path** to the clipboard, and **Show in folder** (reveal file in the file manager).
- Hover over the seek bar shows the exact time and chapter name, not only a thumbnail.
- **Toast notifications** for meaningful changes only (decoder fallback, track switched, frame generation paused, update available), short and non-blocking, and individually mutable.
- **Hide everything** key (a clean view with no OSD, overlays or cursor) for screenshots.
- Audio-only mode: shows cover art and a simple visualizer, and doesn't waste GPU on a hidden video.
- Minimized or occluded window: pauses rendering work (and frame generation) while audio keeps playing, then resumes instantly.
- **Mouse wheel over the volume or seek bar** adjusts by fine steps, and holding Shift makes steps finer.
- **Recent files** list in the tray/dock menu and on the empty-window screen, with a thumbnail and progress for each.
- Remembers the **last used folder** for open dialogs and subtitle loading.
- "What's new" shown once after an update, with a dismiss button, never repeated.

## 5. Playlist and Series Handling

**Multiple files and ordering**

- Open multiple files or folders at once. They appear in a playlist panel (toggle with a key).
- **Natural sort** by default (Ep 2 before Ep 10, handles `S01E05`, `1x05`, `[Group] Show - 05 [1080p]`, `Show.05.v2`), with options: name, date modified, size, duration, random/shuffle, reverse.
- **Drag-to-reorder**, multi-select, remove, move to top/bottom, "play next" (insert after current), "play last".
- Save/load playlists (M3U/M3U8, plus own JSON with metadata). Playlist is auto-saved and restored on crash or restart.
- Duplicate detection with an option to skip.
- Shows duration, watched status (unwatched / partial / watched) and series/episode label per item.
- **Gapless transition** between files where the format allows, and a configurable end-of-file behavior: next, stop, loop, close.

**Series auto-detection**

- When one file is opened, the player scans its **folder** and builds a candidate series:
  1. Parse filenames to extract title, season, episode, and release-group noise (ignore resolution/codec tags).
  2. Group by matching title and season; handle specials (`OVA`, `SP`, `S00`), multi-episode files, and absolute numbering.
  3. Fall back to plain natural-sort order of video files in the folder.
  4. Also look at sibling folders (`Season 2`) when the folder structure indicates seasons.
- Behavior: when an episode ends, **auto-play the next** with an optional "Up next in 5s" overlay (cancel, play now). Setting to disable. Never auto-advance into a different series by accident.
- The user can **correct the detection** (reorder or remove items) and the correction is remembered for that folder.
- Handles missing episodes (gap in numbering) with a visible gap marker rather than silently skipping, configurable.
- Reopening any episode of a known series offers to resume the most recent unwatched/partial one ("Continue S01E07?").

**Per-series memory** (stored under a series ID)

- Audio language and track, subtitle language/track/on-off, subtitle delay, audio delay, subtitle style preset, upscaler/frame-gen profile, aspect/crop, skip-intro preference, playback speed (optional).
- Smart track matching: if the user picked "Japanese audio + English subs" last episode, pick the equivalent tracks by language/title/flags on the next, even if track order differs.

## 6. Resume and Watch History

- **Resume position** is saved every 5 seconds while playing, on pause, on seek, on exit and on crash recovery. Written atomically (SQLite WAL).
- Files are identified by a **fast partial hash** (e.g. size + hashes of first/last chunks and middle sample) plus path, so history survives moves, renames and drive-letter changes. Network streams are identified by normalized URL.
- Auto-mark as watched at about 90% (configurable) or when credits chapter begins; resume is cleared when watched, and a "Resume at" is ignored if within the first 10 seconds or last 30 seconds.
- **History view:** recent files, continue watching list, per-series progress, search, delete entry, clear all, and an option to disable history entirely or exclude folders (incognito mode toggle).
- Export/import history as JSON.

### 6.1 Media identity and storage

- Keep `xen.toml` and `xen.sqlite` in the user data directory. A `portable` marker or `--portable` selects the adjacent `xen-data/` directory. Keep a portable macOS installation’s data outside the application bundle.
- For local media, feed the file length as an unsigned 64-bit little-endian value into SHA-256. Then hash up to 65,536 bytes at each of three offsets, in order — zero, the integer midpoint and `max(0, length - 65536)`. Include overlapping samples. Encode the first 16 digest bytes as lowercase hexadecimal. Keep the OpenSubtitles movie hash separate.
- For stream identity, trim whitespace, lowercase the scheme and host, remove a leading `www.` and trailing path slashes, discard empty query entries and entries starting with `utm_`, `si=` or `feature=`, then sort the remaining entries. Use this key for history only. Play the original URL so signed links retain their parameters.

## 7. Subtitles

**Display and styling**

- Full ASS/SSA rendering via libass (animations, positioning, fonts embedded in MKV), SRT, VTT, SUB/IDX, PGS/VobSub (image-based), MicroDVD, SAMI, TTML, and more via FFmpeg.
- Style controls: font, size, bold/italic, color, outline, shadow, background box, opacity, margins, vertical/horizontal position, line spacing, alignment, scale with window. Option to **override ASS styling** (off, partial, force) for readability.
- Save as **style presets**, switch quickly, bind a preset to a series.
- **Two subtitle tracks at once** (primary at bottom, secondary on top), each with own style and delay. Common use: native + English.
- Encoding auto-detection (UTF-8, UTF-16, Windows-125x, Shift-JIS, GBK, Big5, EUC-KR etc.) with manual override and live preview.
- **Auto-load** external subtitles by matching filename in the same folder, `Subs/` and `Subtitles/` subfolders, with language suffix parsing (`.en.srt`, `.ja.ass`, `.forced.srt`).
- Track selection by language preference list, forced-subtitle handling, SDH preference, default on/off.
- Subtitle visibility toggle, cycle track, and "jump to previous/next subtitle line" (very useful for language learners). Optionally pause at end of each line.

**Delay (shift)**

- Subtitle delay +/- with configurable step (default 100 ms, fine step 10 ms, coarse 1 s). Shows current delay in OSD. Separate delay for primary and secondary tracks. Reset key. Saved per file/series.

**Two-point sync (your "voice mark + subtitle mark" feature)**

- Open **Sync Mode** (key or menu). A panel shows a list of subtitle lines beside the video.
- Step 1: Pick an early line. Seek the video to where that line is actually spoken, press **Mark Voice** (A). Select the subtitle line that should appear there, press **Mark Subtitle** (A).
- Step 2: Repeat near the end of the video for a second pair (B).
- Press **Sync**. With one pair the player applies a constant offset. With two pairs it computes a **linear transform** `new_time = a * old_time + b` that fixes both offset and drift (frame rate mismatches like 23.976 vs 25).
- Preview before applying: live toggle between original and synced timing. **Undo/redo** and "Reset" always available. Warns if the result looks unreasonable (e.g. negative scale or huge drift).
- Options: apply for this session only, save as new file (`name.synced.srt`), or overwrite (with automatic backup `.bak`). Works on ASS and SRT; ASS animation tags and karaoke timings are scaled consistently.
- Extra helpers: **auto-sync suggestion** using audio voice activity detection against subtitle timing (optional, offline), and a quick **frame-rate conversion** (23.976 to 25, 24 to 25, etc.).

**Subtitle tools (module)**

- **Convert** between SRT, ASS, VTT, SSA, and plain text. Keep styles when possible.
- **Embed into video:**
  - *Soft embed:* mux subtitle(s) into MKV or MP4 (mov\_text) with FFmpeg stream copy. Fast, lossless, set language/title/default/forced flags. Writes a new file by default; never modifies the original unless the user chooses.
  - *Hard burn-in:* re-encode with subtitles rendered into the picture. Choose encoder (NVENC, QSV, AMF, VideoToolbox, or x264/x265 CPU), quality (CRF/bitrate), and trim range. Shows progress, ETA and cancel.
  - Can embed fonts for ASS subs.
- **Online search:** OpenSubtitles and other providers via a provider interface. Search by **file hash**, then by title/episode, with language filters, ratings and download counts shown. One-click download and apply, with a preview of the first lines. Own API key supported in settings.
- **Edit:** basic line editor (text, start, end), split/merge lines, and spell-check, for quick fixes without leaving the player.
- **Speech-to-text (Whisper, module):** generate subtitles locally with whisper.cpp or faster-whisper, GPU accelerated with CPU fallback, model size selectable (tiny to large). Language auto-detect, optional translation to English, progress shown, results saved as SRT. Opt-in and clearly labelled as machine-generated.

## 8. Upscaling

All upscaling is **real-time, GPU-based, and applied in the video render pipeline before subtitles** (so text stays sharp). It is a module with a clean preset selector.

**Available methods**

- Built-in scalers: bilinear, bicubic, spline36, Lanczos, EWA Lanczos (Jinc), mitchell, catmull-rom.
- Shader-based: **FSR (1.0 EASU/RCAS)**, **FSRCNNX** (several sizes), **RAVU**, **NNEDI3** (heavier), **SSimSuperRes**, **Anime4K** (modes A, B, C, and their combined variants, in Fast/HQ sizes), **CAS** sharpening, an **NIS**-style shader, and an integer/nearest-neighbor mode for pixel art.
- ML upscalers: optional **Real-ESRGAN / Real-CUGAN style models** via a Vulkan/ncnn runtime for users with powerful GPUs, with a performance warning.
- Downscalers: SSIM downscaling, Lanczos, with correct gamma handling.

**Behavior and UX**

- **Presets:** Off, Light (FSR/Spline36), Balanced (FSRCNNX), Anime (Anime4K), High Quality (RAVU/NNEDI3), Pixel Art (integer), Custom. Each preset lists expected GPU load.
- **Auto-suggest:** on first run (and on demand) run a quick benchmark to detect GPU tier and recommend a preset. Stored in the profile.
- **Smart switching:** apply only when source resolution is below a threshold (e.g. below 1080p on a 1080p display), only for certain content (detect anime via series tag or user flag), and disable when dropped frames exceed a threshold (with a toast and automatic fallback to a lighter preset).
- **Custom shaders:** user can add `.glsl`/`.hook` shaders, drag to reorder the chain, enable/disable individually, and see the per-pass time cost in the stats overlay.
- **A/B compare:** hold a key to toggle processing on and off, or show a split-screen comparison with a draggable divider.
- **CPU fallback:** if no suitable GPU (or a driver problem) is detected, shader presets are disabled except for the CPU-friendly scalers (bicubic/Lanczos via software renderer), and the UI says why.

### 8.1 Upscaling presets

Keep preset IDs stable for existing profiles. Show expected load and any missing shader pack before applying a preset.

| ID | Processing |
| --- | --- |
| `off`, `pixel` | Bilinear or nearest-neighbor sampling respectively |
| `light` | FSR 1.0 EASU and RCAS, with Spline36 fallback |
| `balanced` | FSRCNNX luma scaling and EWA Lanczos chroma scaling |
| `anime`, `quality` | Anime4K Mode A or RAVU zoom with SSimSuperRes respectively |
| `nnedi3`, `sharp`, `nvidia` | NNEDI3, Lanczos with CAS, or an NIS-style shader respectively |
| `custom` | User-selected scaler and ordered shader chain |

## 9. Frame Generation

Goal: smooth motion that is **good quality and heavily customizable**, in the spirit of the Lossless Scaling app, which offers selectable generation versions, fixed and adaptive modes, a flow scale setting, a performance mode, dual-GPU offload and per-profile settings. Here it is adapted to **video playback**, where we have the advantage of decoded frames, known timestamps and the ability to buffer ahead.

### 9.1 Tiers (user picks, or Auto)

| Tier | Method | Hardware | Notes |
| --- | --- | --- | --- |
| **T0: Blend** | Frame blending / mpv-style temporal interpolation (`tscale` such as oversample, linear, mitchell) with display-resample | Any GPU, light CPU path | Cheapest; smooth but can look soft. Default fallback |
| **T1: Optical-flow (shader)** | Motion-compensated interpolation in a compute/fragment shader (block matching or dense flow, pyramid based) | Any Vulkan / D3D11 / Metal capable GPU; vendor neutral | Main "fast and good" option. Has a "Performance" light model and a "Quality" model |
| **T2: AI interpolation** | **RIFE** (several model versions) run through a Vulkan/ncnn runtime by default; optional ONNX Runtime / TensorRT / DirectML / CoreML backends | Mid to high-end GPU | Highest quality, highest cost. Needs headroom to keep real-time |
| **T3: CPU fallback** | Low-resolution optical flow on CPU (multi-threaded, SIMD) with upsampled flow, or automatic drop to T0 | Any CPU | Only practical for SD/720p at 2x. Otherwise the UI recommends T0 or offline mode |

Optional **offline interpolation** (render to a new file with FFmpeg + the chosen model) is available as a tool for weak machines, as a separate command, not part of live playback.

### 9.2 Modes and customization

- **Mode: Fixed multiplier** (2x, 3x, 4x, up to 8x for high-refresh displays) or **Adaptive/target** (pick a target such as the display refresh rate; the engine uses fractional multipliers to reach it). Adaptive keeps frame pacing even when source and display rates don't divide evenly (24 fps on 60 Hz, 25 on 144 Hz).
- **Target FPS:** match display refresh, or a custom number.
- **Flow scale (30% to 100%):** the resolution at which motion is estimated. Lower = faster and fewer artifacts on fast motion, but less precise. Default 75% on mid GPUs.
- **Performance mode (on/off):** uses a lighter model. Auto-enabled on weak GPUs.
- **Quality presets:** Fast, Balanced, Quality, Ultra (each maps to a model + flow scale + search range).
- **Model selection:** per tier (e.g. shader flow v1/v2, RIFE 4.x variants, an anime-tuned RIFE model for animation).
- **Content type presets:** Live action, Animation (handles on-ones/on-twos animation timing so frames drawn at 12 fps aren't wrongly interpolated), Screen recording/low-motion.
- **Artifact control:**
  - **Scene-change detection** (skip interpolation at hard cuts, with sensitivity slider).
  - **Artifact masking:** reduce blending in regions with unreliable motion (occlusions, repeated patterns, fast pans) and fall back to blend for those pixels.
  - **Max motion threshold:** disable interpolation for frames with extreme motion.
  - **Edge protection** for letterbox bars and on-screen logos/text (detect static regions and keep them stable).
  - Frame generation runs **before** subtitle rendering, so subtitles are never warped.
- **Latency and sync:** the pipeline reports its latency to the player and delays audio accordingly so A/V sync is preserved. Option for a larger look-ahead queue (smoother, more latency) or minimal queue. Instant seek flushes the queue and shows the nearest real frame immediately.
- **GPU selection:** choose which GPU runs generation, and **dual-GPU offload** (render on one GPU, interpolate on another) with a clear note about PCIe bandwidth. Default is auto.
- **Resource limits:** cap GPU usage (e.g. 80%), pause generation when on battery power, and when the window is minimized or not focused.
- **Automatic safeguards:** if the pipeline cannot keep up (frame time exceeds budget for N seconds), it automatically steps down: lower flow scale, then performance mode, then lower tier, then off, and tells the user. Source fps above a set limit (e.g. 60 fps content) disables generation by default. Generation is also paused when source fps is very low (below about 10 fps) to avoid heavy artifacts.
- **Per-profile / per-series settings:** every parameter above can be saved in a profile and bound to a series, folder, resolution, or file type.
- **Compare and diagnose:** one-key toggle, split-screen view, and stats overlay showing source fps, output fps, generation cost in ms, queue depth, dropped frames, and active model.
- **Warnings:** text explaining that generation can produce artifacts on fast motion and text, that a source of around 24 fps or more gives the best results, and that latency increases slightly. Shown once, with a "don't show again".

### 9.3 Technical approach

- Frame generation is implemented as a **render-pipeline stage** between decode and display. For T0/T1 it uses libplacebo/mpv shader hooks or a custom compute stage with GPU textures that never leave VRAM. T2 passes tensors via zero-copy interop (Vulkan external memory, CUDA/D3D11 interop) where available, otherwise a copy path with a performance warning.
- Timing is based on the source PTS: for each output vsync, the engine selects the two surrounding source frames and an interpolation factor `t`, giving correct pacing for any source/display ratio.
- The generator runs in a **worker process**; if it crashes or the GPU resets, playback continues with plain frames.

### 9.4 FPS and Performance Overlay

A toggleable on-screen overlay (default key: `F`, cycles through the levels below) that shows exactly what the video pipeline is doing. Its core job is to answer: *what is the original frame rate, and what frame rate am I actually seeing after generation?*

**Levels**

- **Off.**
- **Minimal:** one line, for example `24 fps → 60 fps (2.5x, FG on)`.
- **Standard:** adds dropped frames, frame time, active decoder and active upscaler.
- **Detailed:** everything in the list below, plus live graphs.

**What it shows**

- **Original (source) fps:** the file's declared rate and the **measured** rate. Variable frame rate files show `~23.98 VFR`.
- **Output (total) fps:** real frames plus generated frames, as actually presented to the display, and the **multiplier** (for example 2x, or 2.5x in adaptive mode).
- **Frame counts:** real frames shown, generated frames shown, and the share of generated frames (for example `60% generated`).
- **Dropped frames,** split into decoder drops, renderer drops and display (missed vsync) drops, with a running total and a per-second rate.
- **Frame time:** average, 1% low and worst, in ms, with a small **frame-pacing graph** so uneven pacing is visible.
- **Frame generation status:** a badge (`FG ON / OFF / PAUSED`), active tier and model, flow scale, generation cost in ms, queue depth, added latency, and the reason if it was automatically paused or stepped down (for example "GPU too busy" or "scene cut").
- **Display:** current refresh rate, sync mode (vsync, display-resample), and whether the refresh rate was auto-switched.
- **Video:** resolution in and out (for example `720p → 1440p`), active upscaler preset, codec, bitrate, HDR or SDR, and tone-mapping mode.
- **Decoder:** hardware or software, and which one (NVDEC, D3D11VA, VAAPI, VideoToolbox, CPU).
- **Resources:** GPU load, VRAM use, CPU load, player memory use, and optionally GPU temperature, each with a colored warning when near the limit.
- **Streams:** cache fill, download speed and buffer health.

**Behavior and customization**

- Choose which fields appear, their order, the corner or position, size, font, opacity and background. Presets: Minimal, Gamer-style, Debug.
- **Color coding:** green when output matches the target, yellow when close to the limit, red when frames are dropping.
- Updates about twice a second for text (smoothed so the numbers don't flicker), and in real time for graphs.
- Per-profile setting (for example always show it in the *Frame Gen* profile).
- **Excluded from screenshots and recordings** by default, with an option to include it.
- **Log to file:** optional CSV log of fps, drops, frame time and resource use over the whole playback, for debugging or sharing.
- Available over the IPC/JSON API so scripts and plugins can read the same numbers.
- Costs almost nothing when hidden, and the overlay itself must never cause dropped frames.

### 9.5 Interpolation backends and overload handling

Show the requested mode, the actual processing path and the reason for any fallback.

| Setting | Processing path | Required behavior |
| --- | --- | --- |
| `auto` | Capability selection | Choose Flow on mid/high GPUs with VapourSynth, CPU on unsupported GPUs and Blend otherwise. |
| `blend` | mpv display interpolation | Provide a low-cost option without external interpolation models. |
| `flow` | VapourSynth with MVTools | Allow block search and quality adjustments. Use Blend if the VapourSynth bridge is absent. |
| `rife` | VapourSynth RIFE plugin with Vulkan | If the plugin fails, try MVTools, then pass through the source. Missing VapourSynth follows the Blend fallback. |
| `cpu` | FFmpeg minterpolate | Limit generated output to 60 fps without reducing a higher native rate. For adaptive mode above 720p, warn about cost and offer offline rendering. |

A zero target selects the display refresh rate. Use 60 Hz when refresh is unknown. Fixed mode accepts factors from 2 through 8. At 24 fps on a 165 Hz display, CPU interpolation should target 60 fps. A display refresh estimate alone does not prove that generated frames reached the screen.

**Recovery under load.** Once per second during active playback, compare the increase in dropped frames with `max(2, ceil(max(source_fps, 24) / 20))`. Add one to a pressure counter when the threshold is met, otherwise subtract one down to zero. At four, take one corrective action, reset the counter and wait six samples before acting again. When automatic reduction is enabled, lower eligible flow scales above 50% by 25 percentage points with a 30% floor, then try performance mode, then a lighter tier or off. Allow a lighter shader preset when interpolation no longer takes priority. Explain each change and leave saved preferences intact.

### 9.6 Offline video and subtitle processing

Keep offline processing independent of playback. Offer a separate output file for FFmpeg motion interpolation at a chosen frame rate, RIFE GPU interpolation by a multiplier, and Real-ESRGAN upscaling with an animation option. Distinguish the standalone RIFE executable from the live VapourSynth plugin. Report missing dependencies with a direct route to Modules.

For image-sequence jobs, show extraction, processing and encoding progress. Warn about temporary disk use, isolate each job’s work directory and clean it up on completion or cancellation. Preserve the source and its audio. Expose encoder selection, including software x264/x265 and available NVENC, QSV and AMF encoders. Map the quality control to the selected encoder.

Whisper generation extracts mono 16 kHz PCM audio locally. Offer transcription or translation into English, label the result as machine-generated and allow cancellation. Keep subtitle remuxing without video re-encoding separate from permanent burn-in.

## 10. Streaming and Network Playback

- **Open URL** dialog and paste/drag support. Accepts direct media links (mp4, mkv, m3u8, mpd), HLS/DASH adaptive streams, RTMP/RTSP, and any page URL supported by **yt-dlp**.
- **yt-dlp manager:** bundled or auto-downloaded, one-click update, version shown, path override. Failure gives a readable reason (geo-block, login required, extractor broken, update available) instead of a raw stack trace.
- **Quality selection:** auto (best that fits bandwidth), manual list (resolution, codec, fps, bitrate), max-resolution cap, prefer codec (AV1/VP9/H.264), separate audio+video stream merging handled automatically.
- **Login/cookies:** import cookies from browser, cookies.txt file, or username/password stored in the OS keychain. Custom HTTP headers, referer and user-agent per site.
- **Streaming subtitles and chapters:** pull available subtitle tracks (including auto-captions), chapters and metadata from the resolver.
- **Network buffering:** configurable cache size (RAM and disk), seekable cache, readahead, buffering indicator with percentage, auto-reconnect on connection drops with retry limits, and cache cleanup.
- **Network shares:** SMB, NFS (OS-mounted), WebDAV, FTP/SFTP, and DLNA/UPnP browsing (optional). Credentials stored securely.
- **Playlists from URLs:** playlist or channel URLs expand to playable lists lazily (don't resolve everything up front).
- **Safety:** warn on opening unusual protocols, respect a user-set protocol allowlist, and never auto-run downloaded content.
- Resume and history work for streams using normalized URLs, and live streams show a **Go live** button and DVR window where supported.

## 11. Controls, Input and Customization

- **Fully rebindable** keyboard, mouse (buttons, wheel, double-click, modifiers), gamepad, and remote/media keys. Multi-key chords and key sequences supported.
- **Keybindings UI:** searchable list of every command, shows the current binding, detects conflicts, supports import/export, and "reset to default". Preset keymaps: Default, mpv-compatible, VLC-like, MPC-HC-like, minimal.
- **Command palette** (Ctrl+Shift+P): fuzzy search for every command, setting and recent file. Commands are listed with their shortcuts, so it doubles as discovery.
- **Customizable UI:** show/hide and reorder controls on the control bar, choose compact or full layout, themes (light, dark, system, accent color, OLED black), UI scale, auto-hide delays, and OSC (on-screen controller) positions. Context menu is configurable.
- **Touch and trackpad:** pinch to zoom, two-finger scroll to seek or change volume, swipe gestures (optional).
- **Mouse gestures:** optional, off by default.
- **Command system:** every action is a named command (`seek 10`, `cycle sub`, `set speed 1.5`, `script-message ...`) that can be bound to any input, run from the palette, called over IPC or CLI, or chained in macros.
- **Profiles:** named bundles of settings (e.g. *Anime*, *Movies*, *Low Power*, *Streaming*). Profiles can **auto-apply by condition**: folder path, file name pattern, resolution, codec, fps, HDR flag, network stream, battery state, or connected display. Manual switching from the palette or a menu.
- **Accessibility:** full keyboard navigation, screen-reader labels for controls, high-contrast theme, large-UI option, and respect for OS reduced-motion settings.
- **Localization:** UI strings externalized, English plus an initial set of popular languages; language selectable at runtime; RTL layout support.

### 11.1 Player layout and motion

Keep the player focused on opening and resuming media. The Library is a view of local watch history, with no automatic disk indexing or account requirement.

- **Library.** Use charcoal surfaces, warm ivory type and orange accents. Give the sidebar direct access to files, folders, links, history, playlist, commands, parties and settings. Collapse it to labeled icons with tooltips at narrow widths. Use a full-width animated sunset landscape behind the latest playable resume item. Show its title, position, time left and Resume action. With no history, show Open file and quick actions. Keep unavailable items visible and clearly marked.
- **Playback.** Give the video the entire viewport. Place Back, title and menus along the top edge. At the bottom, place a full-width chapter timeline above centered play/pause, ten-second jumps and previous/next controls. Group audio on the left and tracks, speed, picture-in-picture and fullscreen on the right. Use edge gradients for contrast. Hiding controls must leave video geometry unchanged.
- **Interaction.** Morph the play triangle into pause bars, show brief center feedback, animate the volume meter and expand the scrubber on hover. During a drag, track the pointer outside the rail, clamp to the media bounds and issue one final precise seek on release. Keep controls visible during interaction and while a menu is open. Hide secondary actions behind a reachable menu before controls overlap.
- **Accessibility.** Keep focus indicators, keyboard navigation, accessible action names, reduced motion, opaque overlays and high contrast. Stop decorative animation when the window is inactive. Reduced motion removes looping scenery, travel, expanding rings and morphs while preserving immediate state feedback.

## 12. Integration

- **System media controls:** SMTC (Windows), MPRIS (Linux), Now Playing (macOS), with media keys, metadata and artwork.
- **CLI:** `xen [options] file|url ...`, with flags for any setting (`--sub-delay=`, `--start=`, `--profile=`, `--fullscreen`), `--no-config`, `--portable`, and exit codes for scripting.
- **IPC / JSON API:** local socket/named pipe exposing commands, property reads, property observation (events) and playlist control. Documented and versioned. Compatible in spirit with mpv's JSON IPC so existing tools can be adapted.
- **Scripting/plugins:** Lua and JavaScript scripts with access to commands, properties, events and OSD drawing, plus UI extension points (menu entries, panels). Scripts live in a user folder, can be enabled/disabled in a Plugins page, and run sandboxed (no network or file access outside declared permissions).
- **Discord rich presence, Trakt/AniList/MyAnimeList tracking:** available only as optional plugins, off by default.
- **Cast / external output:** optional plugin for Chromecast/DLNA. Not in the core.
- **Portable mode:** if a `portable` marker file or folder exists next to the executable, all settings, history, cache and modules are stored there, with no registry or system writes.

### 12.1 Launch options and local automation

- `xen --new-window --start=1:23 --profile=Movies film.mkv` bypasses hand-off and starts at 83 seconds. Invalid start times return exit code 2. Window initialization failure returns 1.
- By default, opening media in another invocation asks the running instance to replace its queue and take focus. `--append` adds items instead. If hand-off fails, open locally.
- `--safe-mode` starts with hardware decoding, shader enhancement and interpolation disabled. Pass additional mpv options through as `--key=value`. Support `--xen-host` and `--xen-join=CODE`.

**Local JSON protocol v1.** When `advanced.ipc` is enabled, listen on `xen-player-ipc.sock` using a Windows named pipe or a local Unix socket. Accept one UTF-8 JSON object per line and return one JSON reply per request. Limit lines to 1 MiB, bound pending requests to 64 and return a timeout error if the UI does not reply within five seconds. Support these requests.

```json
{"open":["episode-02.mkv"],"mode":"append"}
{"command":["seek","10"]}
{"command":["set_property","volume","70"]}
{"command":["get_property","time-pos"]}
{"command":["get_property","xen-stats"]}
{"command":["get_property","xen-party"]}
```

Successful reads return `data` and `"error":"success"`. Report unavailable properties explicitly. `xen-stats` returns `source_fps`, `output_fps`, `drops` and `framegen`. `xen-party` returns `active` and a `members` array containing `nick` and `offset_ms`. Keep invitation secrets out of these replies.

## 13. GPU and CPU Strategy (Hardware Matrix)

Every capability must declare what it needs and what it does without it.

| Capability | GPU path | CPU / fallback behavior |
| --- | --- | --- |
| Decoding | NVDEC, D3D11VA, VAAPI, VideoToolbox | FFmpeg software decode, multi-threaded, auto-switch on error |
| Rendering | Vulkan (gpu-next), then D3D11/OpenGL | Software-safe OpenGL path with reduced features |
| HDR tone mapping | GPU shader | Simple CPU-light tone map (static curve) or SDR-only |
| Upscaling | Shader presets, ML models | Lanczos/bicubic only; heavy presets disabled with reason |
| Frame generation | T1 shader flow, T2 RIFE | T0 blend, or T3 low-res CPU flow; or off |
| Whisper STT | CUDA / Vulkan / Metal | CPU inference (slower, with ETA and smaller model suggestion) |
| Burn-in encode | NVENC / QSV / AMF / VideoToolbox | x264/x265 software encode |
| Thumbnails | HW decode | Software decode, low-priority thread |

**Detection and tiering**

- On first launch (and via Settings > Hardware > Re-detect) the player enumerates GPUs (vendor, VRAM, API support, driver version), checks decode capabilities per codec, and runs a short benchmark. It assigns a **hardware tier** (Low / Mid / High / Unsupported) that picks default profiles.
- Multi-GPU systems (laptops with iGPU + dGPU): choose the GPU per task (render, decode, frame generation) with sensible auto-defaults (iGPU for decode on battery, dGPU for heavy processing when plugged in).
- **Never fatal:** driver crash or device-lost triggers automatic recovery: re-initialize the renderer; if it repeats, drop to the next safer configuration and log why. A "Safe mode" launch flag starts with everything minimal.
- Memory management: cap VRAM use for caches and models, release module memory when disabled.

## 14. Performance and Reliability Requirements

- Cold start under 1 second to a visible window on a typical SSD system; first frame of a local file under 500 ms after open.
- Idle memory (no file) under 150 MB. Modules not loaded until used.
- 4K HEVC 10-bit playback at full frame rate on a mid-range GPU with HW decode and no dropped frames.
- Seeks feel instant (target under 200 ms for keyframe seeks on local files).
- **Crash safety:** playlist, position, subtitle state and sync edits are persisted continuously. On next launch, offer "Restore previous session." Edits to subtitle files always keep a backup.
- **Worker isolation:** frame generation, STT, muxing and fingerprinting crash independently of the main player.
- **Error handling:** every failure maps to a human message and a suggested action ("File is corrupt near 00:41:20. Try skipping ahead," "Codec not supported by your GPU. Switched to software decoding"). Logs viewable and exportable from Help > Logs.
- Handle: broken or truncated files, missing files in playlist (shown greyed out, skipped), very long paths and Unicode filenames, files on disconnected drives, files being written while playing, and zero-byte files.
- No UI blocking: all I/O, scanning, thumbnails, searches and network calls are asynchronous with cancellation.

### 14.1 Render scheduling

**Protect the playback clock.** A pointer movement, overlay repaint or stats refresh must never reinstall the video filters. Compare the effective filter chain with the applied chain and reconfigure only when it changes or the player needs a fresh configuration. Never block the UI thread waiting for a frame’s presentation time. With libmpv’s render API, set `MPV_RENDER_PARAM_BLOCK_FOR_TARGET_TIME` to zero, report swaps and respond to frame notifications.

## 15. Settings Organization

Settings is a searchable page with these groups, each with an "Advanced" fold and a per-setting reset:

1. General (startup, history, single-instance, file associations, language)
2. Playback (resume, auto-next, skipping, speed, loop, end-of-file behavior)
3. Video (decoder, renderer, HDR, color, deband, display sync)
4. Upscaling
5. Frame Generation
6. Audio (device, normalization, delay, passthrough, EQ)
7. Subtitles (languages, style, auto-load, online providers, Whisper)
8. Controls (keys, mouse, gamepad, command palette, gestures)
9. Interface (theme, layout, OSD, window behavior)
10. Streaming (yt-dlp, cookies, cache, network)
11. Profiles (rules and conditions)
12. Modules and Plugins
13. Hardware (detected devices, tier, per-task GPU choice)
14. Advanced (raw config editor, IPC, logging, portable mode, reset all)

Config can be edited by hand (documented file), is hot-reloaded on save, and validated with line-level error messages.

### 15.1 Configuration and profile precedence

- Reload settings when the file changes. Omitted keys use defaults. Report an invalid edit with a line number and retain the last valid settings. An empty binding in `[keys]` removes a shortcut. Apply raw `advanced.mpv_options` last.
- Start with base settings. A forced profile takes priority over automatic selection. Otherwise use the first enabled profile whose conditions all match. A profile without conditions is manual only. Apply remembered series overrides for upscaling and frame generation last.
- Match path substrings case-insensitively. The `when_name_matches` regex sees the full path. Height and fps limits require known, positive values strictly below the limit. Also support stream, HDR and battery conditions. Validate each override as a TOML value for a known `section.key` before applying the profile.

Provide the built-in Anime, Movies, Low Power and Streaming profiles. Anime selects animation processing for paths containing “anime”. Movies uses the quality scaler with debanding off. Low Power selects light scaling, automatic hardware decoding and no interpolation on battery. Streaming requests a 500 MB cache.

The following example defines a custom profile and overrides two shortcuts.

```toml
[keys]
"Ctrl+Shift+F" = "framegen toggle"
"K" = ""

[[profiles]]
name = "SD animation"
enabled = true
when_path_contains = "anime"
when_height_below = 720
set = { "upscaling.preset" = '"anime"', "framegen.content" = '"animation"' }
```

## 16. Data Model (Summary)

- **files**: id, partial hash, last known path(s), duration, resolution, codec info.
- **history**: file id, position, watched flag, last played, play count.
- **series**: id, title, folder roots, detected pattern, user overrides, preferences blob (audio/sub/style/profile).
- **playlists**: id, name, ordered items (file or URL), auto-saved flag.
- **sub\_sync**: file id, subtitle id, offset, scale, backup path.
- **profiles**: id, name, settings JSON, auto-apply conditions.
- **cache**: thumbnails, resolved stream URLs (short TTL), subtitle search results.
- All tables are versioned with migrations; the database can be exported, reset, or relocated.

## 17. Security and Privacy

- No telemetry by default. Crash reports and update checks are opt-in and show exactly what is sent.
- Online features (subtitle search, yt-dlp, model downloads) are clearly labelled, and the whole app works fully offline once modules are installed.
- Credentials and cookies are stored in the OS keychain/credential vault. Cookie files are never logged.
- Downloaded modules, models and binaries are checksum/signature verified. Scripts run with declared permissions.
- Hostile media considerations: keep FFmpeg/libmpv builds up to date, limit protocols, and run resolvers and workers with minimal privileges.
- **Updates:** manual or automatic check, release notes shown, rollback to the previous version, and updates never interrupt playback.

## 18. Testing and Quality Bar

- **Unit tests:** filename/series parser (large corpus of real anime/TV/movie naming patterns), natural sort, subtitle parsers, two-point sync math, time-stretch correctness on ASS, hash stability, resume logic.
- **Integration tests:** libmpv playback of a media corpus (codecs, containers, HDR, interlaced, VFR, broken files), seek accuracy, A/V sync checks, playlist transitions, crash-recovery scenarios.
- **GPU matrix:** NVIDIA, AMD, Intel (iGPU and Arc), Apple Silicon, plus a GPU-less VM for the CPU fallback path. Each module's fallback chain is exercised by forcing failures (kill worker, fake device-lost, disable HW decode).
- **Frame generation quality tests:** reference clips (fast pan, text scroll, occlusion, repeating pattern, animation on twos) with automated metrics (PSNR/SSIM, temporal consistency) and manual review; performance tests to verify the auto step-down logic.
- **Soak tests:** 24h playback loop with seeking, no leaks, no handle growth.
- **Accessibility and localization checks** in CI.

## 19. Acceptance Checklist

The product is complete when all of the following work end to end:

- [ ] Open a single episode and the whole series loads in correct natural order, auto-next works, and track/subtitle choices carry over.
- [ ] Closing and reopening resumes at the exact position, even after moving the file or after a forced crash.
- [ ] Multiple files can be opened, dragged to reorder, saved and restored as a playlist.
- [ ] Every control, key, mouse action and gamepad button can be rebound, and the command palette reaches all commands.
- [ ] Upscaling presets work on GPU, fail gracefully without one, and can be A/B compared live.
- [ ] Frame generation offers blend, shader flow and AI tiers, fixed and adaptive modes, flow scale, performance mode, scene-cut handling, and automatic step-down, with A/V sync intact and a working CPU fallback.
- [ ] Subtitles: styling, dual tracks, delay with fine steps, two-point sync with drift correction and undo, conversion, online search by hash, soft embed and hard burn-in, and optional Whisper generation.
- [ ] Any streaming link supported by yt-dlp plays, with quality selection, cookies, and clear errors.
- [ ] HDR tone mapping, hardware decode with automatic fallback, audio delay, A-B loop, chapters, thumbnails, frame step, screenshots, PiP and always-on-top all work.
- [ ] CLI, JSON IPC, scripting, media-key integration and portable mode are functional.
- [ ] Modules can be enabled/disabled without restarting, and the core stays small and fast with all modules off.

## 20. Explicitly Out of Scope

Music library management, media server or transcoding server, built-in downloader or torrent client, cloud sync, social/sharing features (except Xen watch parties, Section 22), DRM-protected streaming services (Netflix, Disney+ etc.), and mobile apps. These can exist as external tools or plugins but are not part of this product.

## 21. Delivery: Packaging, Updates and Building

The project must produce the following outputs for every release, built automatically in CI and published as **GitHub Releases** assets.

| Platform | Installer | Portable | Notes |
| --- | --- | --- | --- |
| **Windows** (x64, ARM64 if feasible) | Setup `.exe` (or `.msi`) with file associations, shell entry, Start Menu shortcut, clean uninstall | `.zip`, extract and run, settings stay next to the executable | Code-signed if a certificate is available |
| **macOS** (Apple Silicon and Intel, or one universal build) | `.dmg` (drag to Applications) or `.pkg` | `.zip` containing the `.app` bundle, run from anywhere, portable-mode marker keeps settings beside it | Signed and notarized if an Apple Developer account is available |
| **Linux** (x86\_64, ARM64 if feasible) | `.deb` and `.rpm` packages (optionally Flatpak) | **AppImage** and a `.tar.gz` | Dependencies declared in the packages; AppImage and tar.gz need no install |

**Build from source (all platforms)**

- A `BUILD.md` with exact, tested steps per OS: required toolchain and versions, how to fetch dependencies, configure, build, run tests, and produce the packages above.
- One command to build (for example a single script or make/cmake target per platform), reproducible and documented. Dependencies are pinned to exact versions, and optional modules can be switched off at compile time to make a smaller build.
- Linux section lists the packages needed on Debian/Ubuntu, Fedora and Arch.
- CI (GitHub Actions) builds all targets on native runners for each OS and uploads the artifacts together with SHA-256 checksums (and signatures where available).

**Auto-updater (built into the app)**

- Checks the project's **GitHub Releases** (public repo, via the GitHub API) on startup (at most once a day, configurable) and from a manual "Check for updates" button. Channels: stable and optional pre-release/beta.
- Shows the version, release notes and size, with **Update now**, **Later**, and **Skip this version**. Downloads in the background, resumes interrupted downloads, never interrupts playback, and installs on next restart or when the user chooses.
- **Verifies every download** (SHA-256 checksum from the release, plus a signature check where available) before installing. Keeps the previous version for **one-click rollback** if the new one fails to start.
- Picks the correct asset for the platform, architecture and install type (installer vs portable).
- Works behind a proxy, with offline and rate-limit failures handled quietly with a clear message. Update checking can be turned off completely, and sends no identifying data.
- **Per install type behavior:**
  - Windows installer: downloads the new installer and runs it silently. Windows portable: a small helper swaps the files in place after the app exits, keeping the user's settings.
  - macOS: replaces the `.app` bundle in place via a helper after quitting; portable zip works the same way.
  - Linux AppImage and tar.gz: replaces itself in place. **`.deb`, `.rpm` and Flatpak installs do not self-update**; they show an "update available" notice with a link, and the update goes through the system package manager.

**What is not fully possible, or needs the owner's action**

- **macOS builds need a Mac.** They cannot be built on Windows or Linux, so CI must use a macOS runner (GitHub provides them). Without Apple signing and notarization (a paid Apple Developer account), users see a Gatekeeper warning and must right-click, then Open, on first launch. Self-updating unsigned builds is unreliable, so signing is strongly recommended.
- **Windows without a code-signing certificate** shows a SmartScreen warning. This does not stop the app from working, and the warning fades as the app gains reputation. Signing certificates cost money (free options exist for open-source projects, such as SignPath).
- **Linux system packages cannot safely self-update** without root permission, hence the package-manager rule above. AppImage and tar.gz can.
- **A truly single "portable" macOS app** is only partly possible: the `.app` zip runs from any folder, but the OS may still store caches and preferences in system locations unless portable mode (marker file) redirects them, which this spec requires the app to do.
- Auto-update from GitHub only works if the releases are on a **public** repository (a private repo needs a token embedded in the app, which is not safe).
- ARM builds for Windows and Linux depend on every dependency, especially the GPU and AI frame-generation modules, supporting those platforms. If one doesn't, the ARM build ships without that module and says so.

**Delivery checklist**

- [ ] Windows installer and portable zip are produced and tested on a clean machine.
- [ ] macOS installer and portable zip are produced, tested on a clean machine, and signed if possible.
- [ ] Linux packages (deb, rpm), AppImage and tar.gz are produced and tested on at least Ubuntu, Fedora and Arch.
- [ ] `BUILD.md` lets a new developer build from source on each OS with no outside help.
- [ ] The in-app updater finds a newer GitHub release, verifies it, updates, and can roll back, in each install type that supports it.

## 22. Xen: Watch Parties

**Xen** is the built-in watch-together feature. One person hosts a party from their own device, friends join, everyone watches in sync, anyone can use the playback controls (unless the host restricts them), and there is a chat box in the party. **There is no central server, no account and no cloud storage: the party, the chat and any streamed video live on and are served from the host's computer.** Xen is part of the core app but loads only when used, and costs nothing while idle.

### 22.1 Creating and joining

- **Start party:** one button or command (Xen > Start party). The host picks a party name, optional password, max participants (default 8, up to about 20), and the watch mode (22.3).
- **Invite:** a short **party code** and a shareable **invite link** (an `xen://` link plus a copyable text). The code carries what the guest needs to connect (host address, port, key fingerprint). Links expire when the party ends, and the host can regenerate them.
- **Join:** paste a code or open a link; the app opens (or prompts to install) and connects. It shows the party name, host name and participant count before joining.
- **Optional host approval:** guests wait in a lobby until the host accepts. Off by default for friends, on for public links.
- **Nicknames and colors** per participant, set once and remembered. No account required.
- **Late join and rejoin:** a guest who joins late jumps straight to the current position. A guest who loses connection reconnects automatically and resyncs without leaving the party.
- **Party ends** when the host closes it or leaves. The host sees a warning first, and (in sync-only mode) can **transfer host** to another participant.

### 22.2 Roles and controls

- **Everyone can control by default:** play, pause, seek, speed, next/previous episode, change the playlist item.
- **Host can restrict** per party: Everyone, Host and co-hosts only, or per action (for example only the host can change the file). The host can promote co-hosts, mute chat for a person, kick or ban.
- **Local-only settings stay local:** each person keeps their own volume, audio track, subtitle track and style, subtitle delay, upscaling, frame generation, window size and theme. Xen syncs the *playback state*, not personal preferences.
- **Attribution:** every control action shows who did it (for example "Sam paused" or "Ria jumped to 12:40") as a small non-blocking toast and a line in the chat log, so there is no confusion about who is doing what. Can be turned off.
- **Anti-chaos protection:** a short cooldown on rapid repeated actions, plus an optional **vote mode** for seeking or skipping.
- **Shared queue:** the host can always add, remove and reorder media. Guest edits require explicit permission. See Section 23.1 for lifecycle and playback behavior.

### 22.3 Watch modes

| Mode | How it works | Needs from guests | Needs from host |
| --- | --- | --- | --- |
| **Sync only (default)** | Everyone plays **their own copy** of the same file. Only control events and timing are exchanged. | The same file (verified automatically by the partial hash from Section 6; a mismatch warns that sync may be off, for example a different cut or fps) | Almost no bandwidth |
| **Host streams video** | The host's device serves the video to guests over an encrypted connection. Nothing is uploaded to any third party. | Only the app and a connection | **Upload bandwidth of roughly the video bitrate times the number of guests** (a 6 Mbps file for 4 guests needs about 24 Mbps up). The host's computer must stay on |

- **Streaming mode details:** direct serving with seek support (range requests) for files the guests' players can decode, or **live transcoding** with the host's hardware encoder (NVENC, QSV, AMF, VideoToolbox, with CPU x264 as fallback) to reduce bitrate, with a quality cap setting. The app shows an **estimated upload requirement before starting** and warns if the host's measured upload speed is too low.
- **Subtitles and audio tracks** are sent along (embedded tracks come inside the stream; external subtitle files are sent to guests separately, and guests can also load their own).
- Guests **do not keep the file**: streamed data lives in a temporary cache that is deleted when the party ends or the app closes.
- Per-guest **adaptive quality**: the host can lower the cap for a guest with a weak connection.
- **Optional lightweight web guest** (off by default): the host's device can also serve a minimal browser page so someone without the app can watch the stream and chat. Limited to basic playback and chat, and marked optional because it adds HTTPS handling.

### 22.4 Synchronization (this must work properly)

- **Host is the authority.** The host keeps the canonical playback state (position, paused, speed, current item) with a monotonically increasing version number. Every control action from a guest goes to the host, is validated, applied, and broadcast back to everyone. Conflicting simultaneous actions resolve by arrival order at the host, and stale actions are dropped.
- **Clock alignment:** each guest estimates its clock offset and round-trip time to the host with repeated ping measurements (NTP-style, using the median of the best samples). Play and seek commands carry a **target timestamp** slightly in the future, so everyone starts at the same real moment even with different latencies.
- **Drift correction:** every second the guest compares its position with the host's expected position. Under 40 ms: ignore. Between about 40 ms and 1 s: gently adjust playback speed (within 5% either way, imperceptible) until aligned. Over 1 s: hard seek. Thresholds are configurable. Target sync accuracy: **within 100 ms** on typical home networks.
- **Wait for everyone (buffering):** if any participant is buffering or loading, playback pauses for all with a message such as "Waiting for Ria...", and resumes together when all are ready. Can be turned off, and has a timeout so one stuck guest can't block the party forever.
- **Pause, seek and speed** changes are applied together on all devices. Frame stepping and A-B loop sync too, when allowed.
- **Different local setups don't break sync:** frame generation, upscaling or subtitle delay on one device don't change the shared timeline, because Xen syncs media time, not displayed frames. Audio delay is local.
- **Sync status per person:** the participant list shows a green, yellow or red indicator and the current offset in ms.
- **Resume and history:** the party position is saved on the host as normal resume data. Guests do not overwrite their own history unless they choose to.

### 22.5 Chat

- **Chat box in the party panel** (toggle with a key), plus an optional **translucent chat overlay on the video** (fades after a few seconds, configurable position and size, off in fullscreen by default).
- Text messages, emoji, **reactions** (quick emoji reactions that float over the video for everyone), replies to a message, typing indicator, timestamps, join/leave system messages, and **timestamp links**: a time typed in chat (for example 12:40) becomes a clickable jump (respecting permissions).
- Optional small image or GIF paste (size-limited, off by default). Link previews are never fetched automatically (privacy).
- Unread counter badge, notification sound (mutable), and a **do-not-disturb** toggle.
- **Storage:** chat history is stored in the host's local database for the life of the party (and optionally kept after it, with an export to a text file). New joiners receive recent history. Guests keep nothing unless they export.
- Moderation: the host can delete messages, mute or kick people, and set slow mode. Message length and rate limits are enforced on the host.
- **Optional later module:** push-to-talk voice chat over the same peer connections. Not required for the first version.

### 22.6 Networking: how guests reach the host's device

Because everything is hosted on the host's device, Xen tries these connection methods in order and uses the first that works, showing the host a plain-language status ("Reachable from the internet: yes or no"):

1. **Same network (LAN):** automatic discovery on the local network, no setup.
2. **Automatic port opening:** UPnP, NAT-PMP or PCP to open a port on the host's router, plus IPv6 direct addressing when available.
3. **NAT hole punching:** a direct peer-to-peer connection using public STUN servers only to discover addresses (stateless, no data passes through them, configurable and can be turned off).
4. **Bring your own tunnel:** built-in instructions and one-click helpers for Tailscale, ZeroTier, Cloudflare Tunnel or manual port forwarding, with a copyable address.
5. **Relay through a participant:** if a guest has a reachable address, they can act as a relay for guests who can't connect.

All traffic is encrypted end to end between devices (modern authenticated encryption, with the key fingerprint carried in the invite so the guest can verify the host).

**What cannot be fully guaranteed (important):**

- **True "no server at all" is not always possible.** Many home connections use **carrier-grade NAT (CGNAT)**, very common with mobile and some broadband and fiber ISPs, or strict routers. There nobody can connect inbound and hole punching fails, so the host's device is unreachable without some relay. Xen's answers are methods 4 and 5 above. An **optional, self-hosted relay program** (a tiny binary anyone can run on a cheap VPS or home machine they control) can also be supported. Nothing is hosted by the project itself.
- **Streaming mode depends on the host's upload speed**, which is often much lower than download speed on home internet. Sync-only mode avoids this and is the recommended default.
- The **host's device must stay awake and online**, so the app prevents sleep during a party, and the party ends if the host disconnects (except host transfer in sync-only mode).
- The host's IP address is visible to guests who connect directly. The UI says so before starting. Guests' addresses are hidden from each other because all traffic goes through the host.

**Party transport**

Support sync-only playback with a host clock, drift correction, chat, reactions and wait-for-everyone. Invitations encode candidate IPv4 or IPv6 addresses and a 16-byte secret. The transport uses `Noise_NNpsk0_25519_ChaChaPoly_SHA256`, a default port of 47410, a 64 KiB frame limit and a 500-character chat limit.

### 22.7 Security and privacy

- Encrypted connections, optional party password, optional host approval, and an unguessable party code that expires with the party.
- Rate limiting, maximum message and payload sizes, and strict parsing of all network input (no guest can send commands that run anything on the host).
- Guests can only play what the host chooses. No file transfer happens from guest to host. Streamed content is never saved by guests.
- No analytics and no accounts. The ban list is stored only on the host. Leaving the party disconnects everything and stops the host listener.
- The host is responsible for the content they stream, and Xen is meant for personal use among friends. The app shows a short notice before the first party.

### 22.8 Interface

- **Party panel** (side dock, collapsible): participants with sync status, chat, queue, and invite button.
- A small **party badge** on the control bar shows participant count and connection health. Hover shows ping per person.
- Xen commands are in the command palette and rebindable (start party, copy invite, toggle chat, mute chat, leave).
- Works with the FPS overlay (Section 9.4) by adding Xen offset and Xen ping fields.
- CLI and IPC: `--xen-host` and `--xen-join <code>`, plus events (participant joined, state changed) for scripts.

**Timeline indicators**

Show participant initials at their actual offsets on the timeline. Highlight offsets over one second. Keep unread counts, playback attribution and reaction visibility separate from the synchronization logic. A participant changing personal picture or subtitle settings must not move anyone else’s playhead.

### 22.9 Testing and acceptance

- **Network simulation:** automated tests with injected latency (0 to 500 ms), jitter, packet loss and bandwidth limits. Target: stay within 100 ms of the host in typical conditions and recover automatically from drops.
- **Scenarios:** 2, 8 and 20 participants; join and leave mid-playback; host laptop sleeps or changes Wi-Fi; guest on a weak connection (wait-for-everyone and adaptive quality); two people press play and seek at the same moment; different frame generation and upscaling settings on each device; subtitle and audio track differences.
- **Connectivity matrix:** LAN, UPnP router, strict NAT, CGNAT (with tunnel and with participant relay), IPv6, and VPN.
- **Security tests:** malformed packets, oversize messages, spam, wrong password, ban evasion attempts.

**Xen acceptance checklist**

- [ ] A host can start a party and a friend can join using only a code or link.
- [ ] Anyone (by default) can play, pause, seek, change speed and change the item, and everyone stays within 100 ms.
- [ ] The chat works, with history stored on the host, reactions, and timestamp links.
- [ ] Sync-only mode verifies that everyone has the same file; streaming mode works from the host's device with an upload estimate shown first.
- [ ] Wait-for-everyone, late join and automatic reconnect work.
- [ ] The host sees clear connection status, and the CGNAT limitation is explained with working fallbacks (tunnel or relay).
- [ ] Nothing is stored or hosted anywhere except on participants' own devices.

## 23. Desktop controls and VLC feature coverage

This section extends Sections 4–12 and 22. The reference scope is the user-facing desktop VLC 3.0 feature families documented by VideoLAN for Windows, macOS and Linux. Platform modules, individual codec variants, third-party extensions and command-line switches vary by build. The matrix below describes the target Xen design. DESIGN.md records what runs in the standalone browser build.

### 23.1 Party queue

1. On creation, copy the current playlist into a session queue. Opening **Watch party → Queue** must work from both the Library and the player dock. Show the current item, order, unavailable entries and empty state.
2. Hosts may append multiple local files, add recent items, reorder with buttons or keyboard, play an entry and remove any entry. Reject duplicate identities, retain natural episode ordering within a new batch and leave unrelated items in place. Queue edits never remove originals or history entries.
3. Removing the playing entry detaches it from the queue and lets it finish. Next uses the remaining queue. Removing the last entry leaves an empty queue. End of party discards session edits. Guests can control playback under Section 22.2. Queue editing is a distinct permission, off for guests by default.
4. The desktop host must check permissions on every edit, assign a monotonic queue revision, broadcast the new order and send a full snapshot on reconnect or stale revisions. Sync-only messages contain media IDs and display metadata. File paths and invitation secrets stay private. Previewing the host or guest locally never opens a network listener.

### 23.2 Fullscreen activity

- Show transport, title and cursor on pointer motion, taps and keyboard activity. Restart the inactivity timer on each interaction. Default to three seconds with one, two, three, five and never options under **Settings → Interface**. A stationary cursor over the toolbar still times out.
- Fade both edges, hover previews, tooltips and cursor together without changing the video rectangle. In fullscreen, apply this while paused as well. Keep captions, explicit performance overlays and recording indicators visible.
- During a scrub, held control, open menu, dialog or party interaction, keep the controls accessible. Restart the timer after release or dismissal. Tab must restore keyboard navigation. Reduced motion removes the fade.

### 23.3 Subtitle and audio alignment

The default mark sequence follows [VideoLAN’s adjustments and synchronization guide](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/settings/adjustmentsandeffects.html). Two-point correction extends the single offset workflow.

| Command | Default | Result |
| --- | --- | --- |
| Open sync | Y | Show searchable subtitle lines, marks, preview and delay |
| Mark audio | Shift+H | Store the media time of the spoken sound |
| Mark subtitle | Shift+J | Store a selected cue’s original start or the subtitle clock at the playhead |
| Sync subtitles | Shift+K | Apply a valid pair or two pairs to this track |
| Subtitles earlier / later | G / H | Subtract / add the configured step |
| Previous / next line | [ / ] | Seek to the transformed cue start |
| Reset timing | Shift+R | Clear marks, drift correction and manual delay |
| Audio earlier / later | J / K | Change local audio offset in 50 ms steps |
| Go to time | T | Keep seeking separate from subtitle adjustments |

Accept marks in either order. Read the media clock at the exact input event. Keep the unfinished pair when the panel closes. Disable apply until both marks are present. With one pair, shift by audio time minus subtitle time. With two pairs, use the linear transform in Section 7. Reject identical subtitle times and nonpositive scales. Warn when scale departs more than 10% from unity. Allow preview, undo, redo and clearing unfinished marks separately.

For manual correction, accept signed milliseconds and 10, 50, 100, 500 and 1000 ms increments. Positive delay displays captions later. Apply manual delay after the drift transform. Include the same effective timing in exported SRT and keep the original untouched. Audio delay, subtitle delay and party playback position are independent.

### 23.4 Shortcut editor

**Settings → Controls** provides action and chord search, click-to-record, modifier support, conflict feedback, removal, individual reset, reset all and JSON import/export. Esc cancels recording. Never steal a binding silently. Reject invalid imports atomically. A shortcut must work outside its panel, respect focused text fields, and update its on-screen hints. Reserve numeric percentage jumps, focus navigation and system shortcuts. Keep the native global hotkey layer separate from in-window bindings. See [VLC hotkeys](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/hotkeys.html) and [preference categories](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/settings/preferences.html).

### 23.5 Desktop feature matrix

Keep common actions in the player and expose specialist workflows through **Media tools**, commands and optional modules. Capability checks must distinguish playable sources, configurable desktop previews and unavailable operations. The optional catalog and broadcast tools extend Section 20 as user-started modules. The default Library stays history-based with no indexing or permanent media service.

| Area | Xen surface and requirements | Reference |
| --- | --- | --- |
| Open media | Files, multiple files, folders, recent locations, URLs, advanced input options, external audio and subtitle sidecars, start and stop times, caching, alternate instances and associations | [Media](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/media.html), [advanced player guides](https://docs.videolan.me/vlc-user/desktop/3.0/en/advanced/index.html) |
| Optical and live inputs | Disc and tuner panel for CD, DVD, VCD, Blu-ray, mounted images, disc menus, titles, angles, chapters, broadcast programs, guide, tuner and acquisition cards | [Input sources](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/index.html) |
| Transport | Play, pause, stop, variable speed and normal speed, frame advance, multiple jump lengths, seek to time or percentage, A–B loop, editable bookmarks, previous and next item, title, chapter and program | [Playback](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/playback.html) |
| Queue and discovery | Docked, detached, tree, list and icon views, search, sort, shuffle, repeat one or all, save and reopen playlists, optional local catalog, radio, feeds, network shares and discovery | [Menus](https://docs.videolan.me/vlc-user/desktop/3.0/en/gettingstarted/desktopoverview/windows_and_linux/menu_bar.html), [network playback](https://images.videolan.org/vlc/releases/3.0.17.html) |
| Sound | Select or disable tracks, external audio, output devices, balance, stereo and mono channel routing, reverse stereo, surround, passthrough, amplification, normalization, visualization and audio lead or lag | [Audio](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/audio.html), [device and sync FAQ](https://docs.videolan.me/vlc-user/desktop/3.0/en/support/faq/faqwindows.html) |
| Sound processing | Ten-band equalizer, presets, preamp, compressor, room spatialization, stereo widening, independent pitch, headphone output and reset | [Effects](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/settings/adjustmentsandeffects.html) |
| Video and output | Track selection, snapshots and output path, fit, zoom, crop, rotate, mirror, aspect, always on top, detached output, wallpaper, fullscreen, deinterlacing, post-processing, monitor choice, hardware decode and HDR | [Menu commands](https://docs.videolan.me/vlc-user/desktop/3.0/en/gettingstarted/desktopoverview/windows_and_linux/menu_bar.html), [desktop playback](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/index.html) |
| Effects and projection | Live color, levels and geometry, inversion, sepia, grayscale, sharpening, denoise, blur, edges, magnification, color isolation, overlays, marquee, logos, puzzle and wall layouts. Support stereoscopic, 360° viewpoint and spatial audio in capable renderers | [Desktop features](https://images.videolan.org/vlc/releases/3.0.17.html), [advanced usage](https://docs.videolan.me/vlc-user/desktop/3.0/en/advanced/index.html) |
| Captions | Embedded and external tracks, text and bitmap formats, encoding, language, size, font, position, alignment, captions, teletext, search extension, visibility, delay and synchronization | [Subtitle formats](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/subtitles.html) |
| Capture | Record a playing clip, screen, camera or microphone with explicit source choice and permission. Show live status, chosen destination and an always-reachable stop action. Release devices on dismissal or failure | [Recording](https://docs.videolan.me/vlc-user/desktop/3.0/en/basic/recording/video.html) |
| Conversion | Source selection, encoder and container profiles, track copying, transcode, remux, save, audio extraction, merging, batch jobs, permitted disc extraction, filters, subtitle embedding and output validation | [Conversion and transcoding](https://docs.videolan.me/vlc-user/desktop/3.0/en/advanced/index.html) |
| Broadcast and casting | Receiver choice, Chromecast, local preview, HTTP, UDP, RTP, RTSP, multicast, SAP announcements, multiple destinations, mosaic, scheduled playlists, live and on-demand streams. Confirm destination and scope before activation | [Stream output](https://docs.videolan.me/vlc-user/desktop/3.0/en/advanced/stream_out_introduction.html), [streaming and VLM](https://docs.videolan.me/vlc-user/desktop/3.0/en/advanced/index.html) |
| Interface | Simple and advanced settings, minimal mode, toolbar layout, shortcuts, global keys, gestures, skins, localization, tray, extensions, service discovery, console and authenticated remote control, end-of-queue actions | [Interface guides](https://docs.videolan.me/vlc-user/desktop/3.0/en/advanced/index.html), [add-ons](https://docs.videolan.me/vlc-user/desktop/3.0/en/addons/index.html) |
| Diagnostics | Media metadata, codec details, input and output statistics, network counters, messages, log levels, plugin inventory, help, updates, credits and licenses | [Desktop menu reference](https://docs.videolan.me/vlc-user/desktop/3.0/en/gettingstarted/desktopoverview/windows_and_linux/menu_bar.html), [support guide](https://docs.videolan.me/vlc-user/desktop/3.0/en/support/faq/vlcmediaplayer.html) |

### 23.6 Acceptance scenarios

- Host adds two episodes, reorders them, removes the current and final entries, then leaves. Verify continuous playback, unchanged personal history and correct guest permissions.
- Enter fullscreen, move onto a control and stop moving. Verify timeout and cursor hiding. Repeat while paused, dragging, using Tab and with a panel open.
- Rebind Mark audio, reject a conflict, reload, then sync a cue at 12.4 s to a voice at 12.0 s. Expect −400 ms. Add 100 ms manually and verify the exported cue starts at 12.1 s. Test two-point correction, rejected reversed pairs and undo.
- Change frame generation and upscaling during playback. Confirm actual intermediate pixels, changed output dimensions, original-view bypass, source fallback and uninterrupted captions. Report drawn FPS independently of the target.
- Exercise a local clip, bookmark, filter, EQ and queue shuffle. Verify denied capture access releases devices and a desktop preset export neither opens a network endpoint nor starts conversion.
