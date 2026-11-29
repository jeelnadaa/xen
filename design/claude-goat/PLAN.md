# PLAN: Player + Xen design (claude-goat)

**Status:** Approved direction (B · Nightswim + a Cutting Room colour theme), building.
**Mode × depth × effort:** Create · Advanced · **All-out**
**Source of truth for features:** `../../SPEC.md` (sections cited as §n)
**Deliverables:** clickable HTML prototype of the desktop app, brand kit, UI sound set, launch teaser video, DESIGN.md, SCORECARD.md

## 1. Goal
Show exactly what the player will look like and how it behaves: every primary screen, panel, dialog and state from the spec, in all themes, so the implementer can build it with confidence. It is a design prototype (HTML/CSS/JS) running on simulated data, not the product. The real app's stack stays the implementer's choice (§2).

## 2. Confirmed / Assumed / Unknown
| | Item |
|---|---|
| Confirmed (user) | All-out effort · direction B Nightswim · extra theme using Cutting Room colours · dark-first + light · all extras (UI sound, brand kit, teaser) · motion chosen by DENT · surfaces Match · compact pro density · Satoshi liked, 2–3 fonts OK · code-built video scenes · sound may be synthesised or from libraries |
| Confirmed (spec) | Desktop app, Windows primary, Linux + macOS · keyboard-first · themes: light, dark, system, accent, OLED black, high contrast · large-UI option · RTL support · reduced motion · Xen watch parties |
| Assumed | Product keeps the working name **Player**; "Xen" is the party feature. Window chrome shown as Windows 11 (primary platform) with macOS/Linux notes in DESIGN.md |
| Unknown | Final product name, logo ownership, real screenshots of real films (not needed: scenes are original) |

## 3. Requirements (IDs → acceptance → verification)
| ID | Requirement (spec) | Acceptance | Verify |
|---|---|---|---|
| R1 | Empty window / home (§4 recent files, §6 continue watching, §14 restore session) | Recent files with thumbnail + progress, continue-watching, drop zone, Open file / Open URL / Join party, restore-session banner, first-run empty state | Screenshot + keyboard path |
| R2 | Playback view + OSC (§4) | Seek bar with hover time + chapter name + thumbnail, chapter markers, buffered range; play/pause, ±seek, frame step, speed, volume to 200 %, A-B loop, chapters, ends-at clock, elapsed/remaining toggle, fullscreen, PiP, always-on-top; auto-hide | Click + key tests |
| R3 | OSD + toasts (§4) | Seek/volume OSD, toast region (decoder fallback, track switched, FG paused, update), resume toast with Start over (5 s), skip intro, up next (5 s) | Trigger each |
| R4 | Tracks & quick menus (§4, §7) | Audio, subtitle (primary + secondary), video adjustments, speed, screenshot options | Menu keyboard nav |
| R5 | Playlist & series (§5) | Natural-sorted episodes, watched states, gap marker, drag + keyboard reorder, play next/last, sort options, save/load, series detection notice + correction | Reorder by mouse and keys |
| R6 | Subtitles: styling, dual tracks, delay (§7) | Style panel with live preview, presets, override ASS, delay steps with OSD | Change values live |
| R7 | Two-point sync mode (§7) | Line list beside video, Mark Voice/Mark Subtitle for A and B, computed `a·t + b`, preview original/synced, undo/redo/reset, sanity warning, save options | Walk the flow end to end |
| R8 | Subtitle tools (§7) | Online search by hash with results + preview, convert, soft embed, hard burn-in with progress/ETA/cancel, Whisper with machine-generated label | Each tab, progress states |
| R9 | Upscaling (§8) | Presets with GPU load, custom shader chain reorder, smart switching, A/B split divider, CPU-fallback disabled state with reason | Drag divider, toggle |
| R10 | Frame generation (§9.1–9.3) | Tiers T0–T3, fixed/adaptive, target fps, flow scale, performance mode, quality presets, content type, artifact controls, GPU select, limits, auto step-down notice, warning once | All controls labelled |
| R11 | FPS / performance overlay (§9.4) | Off/Minimal/Standard/Detailed via F, live numbers + frame-pacing graph, colour-coded with text, Xen fields | Cycle with F |
| R12 | Streaming (§10) | Open URL dialog, resolving state, quality list, cookies, readable errors, buffering %, Go live | Error + success paths |
| R13 | Command palette (§11) | Ctrl+Shift+P, fuzzy search over commands/settings/recent with shortcuts | Type + arrows + Enter |
| R14 | Settings (§15) | Searchable, 14 groups, Advanced folds, per-setting reset, raw config editor with line error | Search + navigate |
| R15 | Keybindings (§11) | Searchable list, conflict detection, capture new key, presets, import/export, reset | Rebind + conflict |
| R16 | History, modules, hardware (§6, §3, §13) | History with search/incognito; module manager with sizes and GPU needs; hardware tier | Screens |
| R17 | Info panel, go-to-time, A-B loop, sleep timer, PiP, audio-only (§4) | `I` panel, Go to time accepts `1:23:45`/`83m`, PiP mini window, audio-only visualiser | Trigger |
| R18 | Errors & resilience (§14) | Corrupt file, missing file greyed, codec fallback, worker crash notice, safe mode | Trigger each |
| R19 | Updates (§21) | Update available (Update now / Later / Skip), What's new once, rollback | Dialog |
| X1 | Xen start party (§22.1, 22.3, 22.6) | Name, password, max, mode, approval; upload estimate for streaming; IP visibility notice; first-party notice; reachability status with CGNAT explanation + tunnel/relay | Walk |
| X2 | Invite & join (§22.1) | Code + link copy, regenerate; join preview (name, host, count), lobby/approval, nickname + colour | Walk |
| X3 | Party panel (§22.2, 22.8) | Participants with sync dot + offset ms + role, chat, queue, invite; permissions; kick/mute/promote; party badge on control bar with ping | Inspect |
| X4 | Sync states (§22.4) | Wait-for-everyone overlay with timeout, attribution toasts ("Ria paused"), file mismatch warning, reconnecting | Trigger |
| X5 | Chat (§22.5) | Messages, replies, reactions floating over video, timestamp links, typing, system lines, unread badge, DND, slow mode, overlay mode | Send + click 12:40 |
| X6 | End / transfer host (§22.1) | Warning dialog, transfer host in sync-only | Walk |
| T1 | Themes (§11) | Nightswim dark/light, Cutting Room dark/light, OLED black, high contrast, System; accent colour; UI scale / large UI; reduce transparency | Switch all |
| T2 | Accessibility (§11) | Full keyboard, labels, focus visible, reduced motion, RTL toggle, 200 % zoom | verify_page + manual |
| B1 | Brand kit | Player + Xen marks, app icon sizes, favicon, colour + type sheet | Render sheet |
| S1 | UI sound | Opt-in, mute + volume, visual equivalents, never autoplay | Toggle test |
| V1 | Launch teaser | 20–30 s, 16:9 (+ 9:16 cut), music bed synthesised, QA script passes | video_qa.py |

## 4. Phases
1. Tokens (both palettes × light/dark + OLED + HC) → components → shell.
2. Screens R1–R19, then Xen X1–X6.
3. Surfaces at Match, motion plan M1–M14, sound S1.
4. Brand kit B1 → icons/favicon wired in.
5. Teaser V1.
6. Verify (6 widths × themes, keyboard, reduced motion), three evaluators, score, improve to ≥ 9.
7. DESIGN.md + SCORECARD.md.

## 5. Technical strategy (prototype)
Plain HTML/CSS/ES modules, no framework, no build. Native first per MWG: `<dialog>` + `closedby` (with fallback), `popover` for menus/toasts/tooltips (`popover="hint"` where supported), styled `<input type=range>`, `<input type=checkbox switch>` with checkbox fallback, `<progress>`, `<meta name=color-scheme>` theme override, drag-and-drop by moving real DOM nodes + keyboard alternative, View Transitions where supported. Browser support policy for the prototype: **current evergreen browsers; Newly available features only behind feature detection with a working fallback.**

## 6. Risks
| Risk | Mitigation |
|---|---|
| Translucent controls over bright video lose contrast | Scrim + 72 % solid tint min; "Reduce transparency" setting; text measured on worst-case frame |
| Scope (≈40 states) makes some screens shallow | Design tour lists every state; R-matrix in SCORECARD marks depth |
| Satoshi is on DENT's overused list | User's explicit preference; paired with Mozilla Headline + Spline Sans Mono to keep it distinct (logged) |
| Green Cutting Room theme reads "recording" | Use green for accent only; live/recording states use coral + text |
| Fontshare licence for bundling Satoshi in an app | ITF FFL allows commercial use; confirm redistribution terms before shipping (handoff item) |

## 7. Definition of done
Every R/X/T/B/S/V row implemented and traced in SCORECARD.md, all gates G1–G13 reported, score ≥ 9 with no line < 8, DESIGN.md written (Draft until approved).

## 8. Plan audit
| # | Finding | Class | Fix |
|---|---|---|---|
| 1 | Spec is a native app; a web prototype could imply Electron | Major | State clearly in README/DESIGN that HTML is the design medium only; tokens exported as JSON for any toolkit |
| 2 | Spec requires gamepad/touch rebinding; prototype can't show gamepad | Minor | Keybindings screen shows gamepad and mouse columns |
| 3 | No real proof/content risk: participant names are fictional placeholders | Observation | Use clearly fictional first names (Sam, Ria, Milo, Jun) as party members; no real people |
| 4 | Film titles could imply real IP | Major | Invent original titles ("Tidewater", "Low Orbit Diner") with original code-built scenes |
| 5 | Settings has 14 groups; building all deeply is large | Minor | All 14 navigable with real controls; Frame Gen, Subtitles, Interface, Xen-relevant groups deepest |
| 6 | Sound could annoy in parties | Minor | Off by default; per-event mutes; DND respects it |
