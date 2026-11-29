# Player & Xen: Master Telecine Deck

**Design Status:** Complete Production-Grade Specification & Prototype (DENT 2.0 · Effort: All-out · 2026-11-22).  
Open [the interactive preview](index.html) directly in any modern desktop or mobile browser.  
High-resolution 2× Retina master snapshot: [preview.png](preview.png).  
Verification gate reports: [.dent/verify/report.json](.dent/verify/report.json).

---

## 1. Creative Direction & Art Direction

### 1.1 The Concept
- **Concept Sentence:** *A calibrated broadcast telecine console and cinema reference grading suite meets an aerospace heads-up display.*
- **Mood Words:** Calibrated, Razor-sharp, Cinematic.
- **Anti-Words:** Bloated, Toy-like.
- **Metaphor:** The user sits in a calibrated master grading suite in front of a reference monitor. There are zero decorative gradients, no childish bubbly radii, and zero distracting UI elements during film playback. Instead, every millimeter of the interface conveys high-precision engineering: high-density tabular timecodes, calibrated phosphor status lamps, hairline carbon frames, zero-copy GPU shader telemetry, and low-latency peer-to-peer watchroom instrumentation.

### 1.2 Category-Cliché Divergence
Standard media players fall into two predictable traps:
1. **The 1990s Desktop Trap (VLC, MPC-HC):** Drab grey Win32 dialogs, cluttered nested dropdown menus, hidden settings, and zero visual reverence for the film.
2. **The Modern Streamer Slop (Netflix, Web Players):** Massive intrusive gradient cards, opaque overlays, missing timecodes, suppressed technical metadata, and toy-like controls that hide framerates, codecs, and subtitle tracks.

Player & Xen diverges on three distinct axes:
- **Axis 1 (Typography):** High-density tabular mono timecodes (`Consolas`/`ui-monospace`) and technical grotesk metadata (`Inter`) paired with a classical serif film display (`Cinzel`/`Georgia`). Film typography belongs to the art; player telemetry belongs to the machine.
- **Axis 2 (Color & Surface Architecture):** Studio obsidian `#08090B` canvas with dark graphite chassis `#0F1216` and 1px hairline optical rules `#262F38`. Status is conveyed via calibrated phosphor lamps: phosphor amber `#FFB020` (mastering transport & active states), signal cyan `#00F0FF` (GPU pipeline & Xen synchrony), and phosphor emerald `#10B981` (healthy network & zero dropped frames).
- **Axis 3 (Operational Depth):** The player does not abstract or hide technical reality. It exposes a 4-level cycling FPS Diagnostics HUD (Key `F`) with a real-time frame-pacing graph, a two-point linear subtitle drift sync tool (`a·t + b`), an interactive GPU split-screen A/B comparator, and P2P NTP clock alignment metrics.

---

## 2. Workspace & Surfaces

| Surface | Invocation | Purpose & Interaction Model |
|---|---|---|
| **Screening Room Stage** | Default / `Nav: Player` | High-fidelity 16:9 viewport with real HTML5 video / UHD poster frame. Click stage to toggle play/pause. Floating glass status badges auto-hide during playback. |
| **Precision Transport Deck** | Below Stage | 0.1× to 8× pitch-corrected speed, volume boost to 200% with soft peak limiting, frame step forward/back, -10s/+10s seek, and scrub bar with chapter tick marks. |
| **Series & Natural Queue** | Right Dock (Tab 1) | Natural sort ordering (`S01E01`-`S01E04`), drag-to-reorder, watched/partial badges, duration tags, and auto-play next episode toggle. |
| **Timeline Chapters** | Right Dock (Tab 2) | Instant seek jumps to named narrative chapters (Opening, Dawn, Precipice, Scree Descent, Sunset, Credits). |
| **Xen Watch Party Dock** | Right Dock (Tab 3) | P2P room telemetry (`XEN-7892`), latency ping indicators, live chat with clickable timestamp links (`18:42`), and floating video emoji reactions. |
| **Subtitle Studio Modal** | Key `S` / Session Tile | Dual-track rendering (bottom primary + top secondary), two-point linear drift sync (`a·t + b`), live preview, undo/redo, cue editor, and on-device Whisper AI STT simulation. |
| **GPU Processing Lab Modal** | Key `P` / Session Tile | Interactive A/B split-screen drag divider comparing source vs processed frames. Presets for FSR 1.0, FSRCNNX, Anime4K, RAVU, and Frame Gen tiers T0–T3. |
| **FPS Performance HUD** | Key `F` (Cycles 4 levels) | Minimal (1 line), Standard (drops + decoder), Detailed (real-time canvas frame-pacing graph, GPU/CPU load, VRAM, and Xen clock delta). |
| **Media Metadata Inspector** | Key `I` / Session Header | Full file diagnostic: MKV container, HEVC 10-bit HDR10, BT.2020, FLAC 5.1, D3D11VA HW decode status, and cryptographic partial hash. |
| **14-Group Settings Modal** | `Ctrl+,` / Gear Icon | Exhaustive preferences engine covering all 14 categories from `SPEC.md` §15 with instant search filter and per-setting "Reset to Default". |
| **Command Palette** | `Ctrl+K` / `Ctrl+Shift+P` | Fuzzy search over all 45+ commands and keyboard shortcuts with immediate execution. |
| **Tactile UI Sound Engine** | Key `M` / Top Action Bar | Web Audio API procedural synthesis (crisp clicks, seek ticks, toggle chirps, party chimes). Default muted (opt-in). |

---

## 3. Visual System & Design Tokens

### 3.1 Three-Tier Token Architecture
```css
:root {
  /* Primitive */
  --space-2: 2px; --space-4: 4px; --space-8: 8px; --space-12: 12px;
  --space-16: 16px; --space-20: 20px; --space-24: 24px; --space-32: 32px;
  --radius-xs: 2px; --radius-sm: 4px; --radius-md: 6px; --radius-lg: 10px;

  /* Semantic */
  --canvas: #08090B;
  --chassis: #0F1216;
  --panel: #161B22;
  --panel-elevated: #1F2630;
  --rule: #262F38;
  --rule-strong: #384554;
  --text-primary: #F0F4F8;
  --text-secondary: #9AAEC0; /* Contrast >= 7.5:1 */
  --text-muted: #8B98A5;     /* Contrast >= 5.8:1 */
  --accent-amber: #FFB020;   /* Transport & Focus */
  --signal-cyan: #00F0FF;    /* GPU & Sync */
  --status-emerald: #10B981; /* Healthy */
  --status-red: #EF4444;     /* Warning */

  /* Component & Surface Tokens */
  --scrollbar-thumb: #384554;
  --scrollbar-track: #0F1216;
  --range-track: #262F38;
  --range-thumb: #FFB020;
  --scrim: rgba(8, 9, 11, 0.85);
  --focus-ring: 0 0 0 2px #08090B, 0 0 0 4px #FFB020;
}
```

### 3.2 Contrast Verification (WCAG 2.2 AA & AAA)
All color combinations were verified using DENT's `contrast.py`:
- `#FFB020` on `#08090B`: **10.89:1** (Pass AA, Pass AAA)
- `#00F0FF` on `#08090B`: **14.14:1** (Pass AA, Pass AAA)
- `#F0F4F8` on `#08090B`: **18.02:1** (Pass AA, Pass AAA)
- `#9AAEC0` on `#08090B`: **7.57:1** (Pass AA, Pass AAA)
- `#10B981` on `#08090B`: **7.85:1** (Pass AA, Pass AAA)

### 3.3 Built-in Surfaces at Match Level
Per DENT Rule G8 and Google's Modern Web Guidance:
- **Range Sliders:** Completely customized track and thumb with hover scale and keyboard focus rings.
- **Scrollbars:** Matched to `--scrollbar-thumb` and `--scrollbar-track`; width set to accessible 8px.
- **Text Selection:** `::selection` styled to brand amber with dark readable text.
- **Checkboxes & Switches:** Custom CSS switch controls using native inputs.
- **Dialog Backdrops:** Native `<dialog>::backdrop` with optical blur and high-contrast scrim.
- **File Inputs:** `::file-selector-button` styled to match secondary button tokens.

---

## 4. Native Implementation Handoff

| Spec Area | Front-End Design Contract | Native Engine Boundary (libmpv / FFmpeg / OS) |
|---|---|---|
| **Core Playback (§4)** | Renders timeline, transport controls, OSD badges, and time remaining clock. | libmpv C API handles decoding, D3D11VA/NVDEC hwdec, Vulkan `gpu-next` presentation, and dynamic peak HDR tone mapping. |
| **Series & History (§5–6)** | Displays natural sorted queue, watched flags, and auto-play countdown. | File identification via partial cryptographic hash (size + chunk hashes) in SQLite WAL database. |
| **Subtitles (§7)** | Two-point sync math calculates `a = (vB - vA)/(sB - sA)` and `b = vA - a*sA`. Live preview and dual-track styling. | libass renders ASS/SSA subtitles with scaled animation tags; FFmpeg handles soft muxing and hard burn-in encoding. |
| **GPU Upscaling (§8)** | Interactive A/B split comparator and shader preset switcher. | libplacebo applies GLSL shaders (FSR, Anime4K, RAVU) in VRAM before subtitle pass. |
| **Frame Generation (§9)** | Tier selector (T0-T3), flow-scale slider (30-100%), and automatic step-down safeguards. | Worker process hosts RIFE neural network (Vulkan/ncnn) or optical-flow compute shaders; audio delayed to match latency. |
| **Performance HUD (§9.4)** | Renders 4-tier OSD and 60Hz canvas pacing graph. | Collects live telemetry from mpv properties (`estimated-vf-fps`, `drop-frame-count`, `vsync-ratio`). |
| **Settings Engine (§15)** | 14-group searchable preferences tree with per-setting reset. | Persists atomically to human-readable JSON (`portable/config.json`). Hot-reloads without restart. |
| **Xen Watch Parties (§22)** | Renders P2P dock, room code, guest list, chat with timestamp links, and floating reactions. | Local P2P listening socket with Ed25519 authenticated encryption; NTP clock sync aligns playback timestamps. |

---

## 5. Decision Log (Attribution)

| Decision | Choice | Why | Source |
|---|---|---|---|
| Aesthetic Base Style | Utilitarian Base + Dark Tech Accent | Calibrated reference grading monitor; no cartoonish gradients or toy controls | DENT `styles/utilitarian.md` + `styles/dark-tech.md` |
| Primary Palette | Obsidian `#08090B`, Amber `#FFB020`, Cyan `#00F0FF` | Highest contrast (10.9:1+), calibrated telecine status lamps | DENT `color.md` + `scripts/contrast.py` |
| Subtitle Two-Point Sync | Linear drift equation $t' = a\cdot t + b$ | Solves frame-rate mismatch (e.g. 23.976 vs 25 fps) with reversible preview | `SPEC.md` §7 + Agent judgment |
| Dialog Architecture | Native HTML `<dialog>` with `.showModal()` | Accessible top-layer focus trapping and keyboard Escape dismissal | Modern Web Guidance (`mwg:dialog`) |
| GPU Comparison | Draggable A/B Split Screen Divider | Instant visual confirmation of shader upscaling and edge sharpening | DENT `recipes/app-and-dashboard.md` |
| Performance HUD | 4-Level Cycling OSD (Key `F`) with Canvas Graph | Direct fulfillment of SPEC §9.4 with real-time frame pacing diagnostics | `SPEC.md` §9.4 + User |
| Watch Party Latency | NTP-style Ping & Micro-Speed Adjust (±5%) | Eliminates audio pops during drift alignment within 100ms target | `SPEC.md` §22.4 |
| UI Tactile Sound | Web Audio API procedural synthesis with toggle | Tactile audio confirmation without external assets; opt-in default | DENT `references/audio/sound-design.md` |
| Reduced Motion | Element-scoped reduced-motion rules (no `*` reset) | Passes DENT G10 and MWG G13 compliance without layout shifts | Modern Web Guidance (`mwg:reduced-motion`) |
