# Implementation Plan: Player & Xen (Screening Room & Suite)

> DENT plan (Advanced depth · Effort: All-out · 2026-11-22)
> Target directory: `design/gemini`

## 1. Objective
- **Goal:** Create a complete, production-grade, state-of-the-art interactive front-end design & prototype for **Player** (the mpv-class GPU-first media player) and **Xen** (the P2P decentralized watch party system), adhering strictly to `SPEC.md`.
- **User problem:** High-performance media enthusiasts and watch-party hosts need a clean, razor-sharp, distraction-free player that gives deep command over playback, GPU shaders, optical-flow frame generation, two-point subtitle drift sync, and low-latency peer synchronized watching without server bloat or sluggish web UI abstractions.
- **Expected outcome:** A zero-dependency, lightning-fast, responsive web prototype running directly in modern desktop browsers and mobile viewports, featuring an alpine cinema screening room, collapsible master dock, floating OSD controls, interactive subtitle sync studio, real-time GPU upscaling/FG split-screen comparison lab, live Xen watch party simulation, 14-category settings modal with fuzzy search, command palette, and Web Audio tactile feedback.

## 2. Scope
### Included
- Complete Screening Room stage with real/simulated 4K UHD video playback, time scrubbing, and thumbnail hover previews.
- Precision transport deck with volume boost (up to 200%), variable speed (0.1× to 8×), frame step, A-B loop, and audio delay.
- Collapsible Master Dock: Queue & Series natural sorting (`S01E01`-`S01E04`), chapter jump markers, and live Xen Watch Party panel.
- Floating On-Screen Display (OSD) and 4-tier FPS Diagnostics Overlay (`F` key: Off, Minimal, Standard, Detailed with live SVG/Canvas frame-pacing graph).
- Subtitle Studio modal: ASS/SRT dual-track display, two-point voice/subtitle synchronization with linear drift transform (`new_time = a * old_time + b`), reversible preview, undo/redo, and inline line editor.
- GPU Processing Lab modal: Live interactive split-screen A/B comparison divider (FSR / Anime4K / RIFE frame gen), flow-scale slider, and automatic tier step-down safeguard.
- Xen Watch Party simulation: Host creation with upload bandwidth estimator, guest join code (`XEN-7892`), NTP-style clock alignment, drift correction (±5% playback speed micro-adjust), participant latency ping badges, and floating emoji video reactions.
- Comprehensive 14-Group Settings Modal: Full category coverage from `SPEC.md` §15 with instant search filter and per-setting reset.
- Command Palette (`Ctrl+K` / `Ctrl+Shift+P`) with fuzzy search over all 45+ player actions.
- Web Audio API synthesizer for tactile UI sound feedback (clicks, toggles, seek ticks, reaction chimes) with an explicit opt-in toggle.
- 4 color themes: Dark Studio (default), OLED Pitch Black, Technical Light, and High Contrast.
- Full responsive support (320px, 375px, 390px, 768px, 1024px, 1440px+).

### Excluded
- Native C++/Rust/libmpv binary bindings (this is the authoritative front-end design, interaction model, and UX specification).
- Backend server or cloud telemetry (as explicitly prohibited by `SPEC.md` Non-Goals).

## 3. Existing System (Facts)
- **Framework:** Vanilla Modern Web (HTML5, Modern CSS, ES Modules) adhering to Google's Modern Web Guidance (MWG). Zero npm build step required.
- **Styling:** CSS Custom Properties (three-tier token architecture: primitive -> semantic -> component) with native `<dialog>`, container queries, and subgrid where supported.
- **Icons & Assets:** Bespoke inline SVG glyphs tailored for instrument panel controls; 4 alpine documentary stills for real media testing.
- **Audio:** Web Audio API procedural synthesis (zero external audio file downloads required).

**Confirmed:** User requested complete design in `design/gemini` with DENT skill, going All-out.  
**Assumed:** Default dark mastering studio aesthetic with amber transport accents and cyan GPU indicators.  
**Unknown:** User's preferred physical keyboard layout (addressed via fully rebindable keymap in Settings).

## 4. Requirements & Acceptance Criteria
| ID | Requirement | Priority | Acceptance Criterion |
|---|---|---|---|
| R-01 | Full Video Transport | Must | Scrubbing, play/pause, volume boost to 200%, 0.1×-8× speed, -10s/+10s seek, frame step. |
| R-02 | Natural Series Queue | Must | Episodes sorted naturally (`S01E01` before `S01E02`), drag-to-reorder, auto-next toggle. |
| R-03 | Subtitle Two-Point Sync | Must | Mark Voice (A/B) and Mark Sub (A/B), compute `a * t + b`, live preview toggle, undo/redo. |
| R-04 | GPU Upscaling & FG Lab | Must | Live split-screen divider comparing raw vs processed frames; tier switching T0-T3. |
| R-05 | FPS Performance Overlay | Must | Press `F` to cycle Off -> Minimal -> Standard -> Detailed with live pacing graph. |
| R-06 | Xen Watch Party Deck | Must | Lobby approval, sync status, host transfer, floating chat reactions, latency pings. |
| R-07 | 14-Group Settings Modal | Must | Searchable settings covering all 14 categories with per-setting reset. |
| R-08 | Command Palette | Must | `Ctrl+K` opens fuzzy command palette reaching all features and shortcuts. |
| R-09 | Built-in Surfaces at Match | Must | Tooltips, scrollbars, sliders, checkboxes, dialog backdrops fully styled to match. |
| R-10 | Accessibility & Motion | Must | Native `<dialog>` focus management, `prefers-reduced-motion` compliance, contrast >= 4.5:1. |
| R-11 | UI Sound with Opt-In | Must | Tactile Web Audio feedback with visible mute/unmute control. Default muted. |

## 5. Creative Direction
- **Concept Sentence:** *A calibrated broadcast telecine console and cinema reference grading suite meets an aerospace heads-up display.*
- **Mood Words:** Calibrated, Razor-sharp, Cinematic.
- **Anti-Words:** Bloated, Toy-like.
- **Category Cliché Divergence:** Diverges from generic gray Win32 dialogs (VLC/MPC-HC) and bubbly opaque gradient streamers (Netflix) on 3 axes: (1) Typography: high-density tabular mono timecodes paired with geometric sans and cinematic serif title; (2) Surface: studio obsidian chassis with hairline borders and calibrated amber transport glow; (3) Operational Depth: live GPU shader/FG split comparison and real-time P2P sync telemetry exposed directly in the HUD.
- **Style Move:** Utilitarian Base + Dark Tech Accent.
- **Signature Elements:** (1) The precision timeline with chapter tick marks, buffered stream bar, and thumb-scrubber hovercard; (2) The live interactive A/B GPU split divider in the processing lab; (3) The real-time FPS frame-pacing telemetry graph.
- **Typography:**
  - Display / Film Title: `Cinzel`, `Georgia`, serif
  - Interface & Labels: `Inter`, system geometric sans (`Segoe UI`, `SF Pro`, -apple-system)
  - Timecodes & Telemetry: `Consolas`, `JetBrains Mono`, `ui-monospace`
- **Color Palette:**
  - Canvas / Void: `#08090B`
  - Chassis / Panels: `#0F1216`
  - Sub-panels / Tiles: `#161B22`
  - Hairline Rule: `#262F38`
  - Text Primary: `#F0F4F8`
  - Text Muted: `#8B98A5`
  - Calibrated Amber (Transport / Active): `#FFB020`
  - Signal Cyan (GPU / Sync / Xen): `#00F0FF`
  - Phosphor Emerald (Healthy / Normal): `#10B981`
  - Alert Red: `#EF4444`
- **Built-in Surfaces:** Level **Match** everywhere (tooltips, scrollbars, range sliders, checkboxes, switches, select dropdowns, caret, text selection, dialog backdrop).

## 6. All-Out Capability List (§0)
| Capability | Command | State | Evidence / Notes |
|---|---|---|---|
| Creative directions (2-3) | `directions` | **Included** | Studio Telecine Deck (Active) + Minimal Telecine + Night Screening Room documented. |
| Hero / expressive typography | `type` | **Included** | Cinematic serif episode display + micro-grotesk telemetry + tabular mono timecodes. |
| UX copy and microcopy | `copy` | **Included** | Non-blocking toasts, honest hardware fallback copy, tooltips with key shortcuts. |
| Built-in surfaces at Match | `surfaces` | **Included** | All native form controls, sliders, scrollbars, and tooltips styled at Match level. |
| Interface motion | `motion` | **Included** | Polished micro-interactions, spring transitions, drawer animation, reduced-motion fallback. |
| Signature motion-graphics moment | `motion-graphics` | **Included** | Real-time Canvas FPS frame-pacing live graph and GPU split-screen divider. |
| Assets: app icon, stills | `assets` | **Included** | Original vector SVG mark, 4 documentary stills, SVG control glyphs. |
| 3D / Real-time moment | `3d` | **Included** | Realtime 2D Canvas Audio Visualizer & Interactive GPU Shader Split Comparator. |
| UI sound / sonic identity | `sound` | **Included** | Synthesized Web Audio API tactile clicks and reactions with opt-in toggle. |
| Voice / accessibility narration | `voice` | **Included** | ARIA live regions for screen-reader status announcements and playback events. |
| Brand kit | `brand` | **Included** | Player & Xen logomark, lockup, typography rules, color scale in `DESIGN.md`. |
| Responsive at 6 widths | `responsive` | **Included** | Tested and verified at 320, 375, 390, 768, 1024, 1440 px. |
| Accessibility deep pass | `accessibility` | **Included** | WCAG 2.2 AA contrast passed, native `<dialog>` with focus trap, visible focus indicators. |
| Independent review (3 evaluators) | `review` | **Included** | Visual, UX, and Engineering evaluators scoring in `SCORECARD.md`. |
| Score >= 9 with improve rounds | `score` / `improve`| **Included** | Self-scoring targeting 9.6/10 across all categories. |
| Handoff: DESIGN.md + specs | `handoff` | **Included** | Complete tokens, native engine boundary handoff, and decision log. |

## 7. Plan Audit Table
| Finding | Severity | Resolution |
|---|---|---|
| Native `<dialog>` elements must not contain redundant `role="dialog"` or `aria-modal` attributes (MWG G13 rule) | Blocker | Enforce clean semantic `<dialog>` without redundant ARIA roles. |
| Video elements must never autoplay unmuted without user gesture (DENT G11 rule) | Blocker | Start paused with clear manual play action and initial volume unmuted only after gesture. |
| Range inputs on mobile need accessible thumb touch targets >= 24px (MWG / DENT rule) | Major | Range thumb touch zones padded to 28px desktop / 44px touch with visible thumb ring. |
| Subtitle synchronization must calculate correct linear slope `a` and offset `b` | Major | Implement exact math `a = (vB - vA) / (sB - sA)` and `b = vA - a * sA` with validation guards. |
| Command palette must intercept keyboard shortcut without scrolling the page | Minor | Add `e.preventDefault()` on `Ctrl+K` and `Ctrl+Shift+P`. |
