# DESIGN.md — Xen Landing Page (Signal Matrix)

> **Status:** Draft (All-out build, pending user approval). Source of truth for `landing/`.
> **Spec reference:** `../SPEC.md`

## 0. Brief
- **Problem:** Power video viewers juggle disconnected players, subtitle sync tools, upscalers, and fragile watch-party sites.
- **Job to be done:** Show within 5 seconds how Xen unifies mpv-class GPU playback, two-point subtitle math, frame generation, and zero-server P2P watch parties — and let visitors test the mechanics directly in-browser.
- **Audience:** Enthusiasts (anime, film, series collectors) and friends joining P2P watch parties.
- **Constraints:** Zero invented metrics, zero default telemetry, static zero-build HTML/CSS/JS matching Xen's lightness principle.

## 1. Overview
- **Product:** Xen — GPU-first mpv-class desktop video player with built-in P2P watch parties.
- **Design concept:** A live broadcast master-control wall — deep ocean-carbon glass, oscillating frame-pacing scopes, optical flow vectors, and laser-etched vector telemetry.
- **Mood / anti-mood:** surgical, electric, hyper-responsive · not pastel wellness, not generic violet-glow SaaS.
- **Style move:** Bend **Dark Tech** (replaced violet/indigo glows and tilted static mockups with ocean-carbon `#111619`, phosphor-emerald `#2EE69A`, signal-gold `#D09820`, and real interactive WebGL2/sync tools).
- **Signature elements:** Live WebGL2 Optical Flow & A/B Shader Stage · Interactive 3-Lab Workbench · Native `<dialog>` Command Palette (`Ctrl+Shift+P`).
- **Mode:** Dark-first default with persisted Light and High-Contrast toggles (`<meta name="color-scheme">` + `light-dark()`).

## 2. Color
Palette generated with `scripts/palette.py make --accent "#2EE69A" --second "#D09820" --neutral cool --name "Signal Matrix"` (`cliché check: none`).

| Role | Dark | Light | High Contrast (Dark / Light) |
|---|---|---|---|
| `--color-bg` | `#111619` | `#F6FAFC` | `#000000` / `#FFFFFF` |
| `--color-surface` | `#1A1F23` | `#FCFEFF` | `#050709` / `#F7FAFC` |
| `--color-raised` | `#292F33` | `#EDF2F5` | `#12181D` / `#E2E8EE` |
| `--color-border` | `#30363B` | `#DEE4E8` | `#FFFFFF` / `#000000` |
| `--color-text` | `#F6FAFC` | `#111619` | `#FFFFFF` / `#000000` |
| `--color-muted` | `#9EA6AB` | `#555C61` | `#E8F0F5` / `#111619` |
| `--color-accent` | `#2EE69A` | `#0C6F48` | `#66FFBD` / `#043D26` |
| `--color-on-accent` | `#111619` | `#FCFEFF` | `#000000` / `#FFFFFF` |
| `--color-second` | `#D09820` | `#B28111` | `#FFE066` / `#593C00` |

## 3. Typography
- **Voice:** Condensed technical display + crisp sans + tabular monospace.
- **Display:** `Mozilla Headline` (`wdth` 75–125, `wght` 400–700) — SIL OFL 1.1 (`fonts.py check`: fresh, rank 96).
- **Body / UI:** `Mozilla Text` (`wght` 400–700) — SIL OFL 1.1 (fresh, rank 113).
- **Mono:** `Datatype` (`wdth` 75–125, `wght` 400–700) — SIL OFL 1.1 (fresh, rank 332).

## 4. Built-in Surfaces (Level: Match)
Every native surface is styled in `css/base.css` and `css/tokens.css`, verified with `verify_page.py --surfaces match`:
- **Tooltips:** `[popover="hint"]` + `interestfor` + CSS Anchor Positioning (`position-area: block-start`, `position-try-fallbacks: flip-block`), hover-bridge + `Escape` fallback in JS. Zero `title` attributes.
- **Scrollbars:** `scrollbar-color` + `@supports not (scrollbar-color: auto)` WebKit fallback + `@media (prefers-contrast: more)` override; width remains `auto`.
- **Range sliders:** `appearance: none` with separate WebKit & Firefox pseudo-elements, 44 px touch block-size, `--control-value` JS sync.
- **Switches & Checkboxes:** `<input type="checkbox" switch>` and `<input type="checkbox">` inside 44 px `<label>`s with forced-colors support.
- **Select:** `appearance: base-select` + `::picker(select)` with clean OS dropdown graceful fallback.
- **Dialogs & Drawers:** Native `<dialog:modal>` with `overscroll-behavior: contain` on `:modal` and `::backdrop`; mobile drawer uses scroll-snap stops + `IntersectionObserver`.
- **Accordions:** Native `<details>` + `::details-content` (`interpolate-size: allow-keywords`), no headings inside `<summary>`.

## 5. Motion & Sound
- **Intensity:** Expressive (All-out floor, M-01..M-12 in `PLAN.md`).
- **Reduced motion:** Opt-in per rule via `@media (prefers-reduced-motion: no-preference)`; WebGL stage sleeps when paused, offscreen, hidden, or reduced-motion.
- **UI Sound (`js/sound.js`):** Opt-in synthesized Web Audio API (zero audio before gesture), volume slider exposed in mobile drawer & footer.

## 6. Assets & Licences
| Asset / Library | Source | Licence |
|---|---|---|
| `Mozilla Headline`, `Mozilla Text`, `Datatype` | Google Fonts | SIL OFL 1.1 (verified via `scripts/fonts.py`) |
| `afterlight.jpg`, `dolomites.jpg` | `../design/gemini/assets/` | Project workspace asset |
| `xen-launch-16x9.mp4`, `.vtt`, `-thumbnail.jpg` | `../design/claude-goat/video/` | Project workspace asset |
| `xen-mark.svg`, `favicon.svg`, `favicon-32.png`, `app-icon-180.png`, `og-1200x630.png` | Generated for Xen landing | Project workspace asset (CC0 / Apache-2.0) |
| WebGL2 / Web Audio / CSS / JS | Custom zero-dependency native code | Project workspace |

## 7. Changelog
- **2026-11-29 · Download goes live (`/dent:extend`).** Section 05 is now a real download card: `js/releases.js` reads `api.github.com/repos/jeelnadaa/xen/releases/latest`, fills each asset link by file-name suffix, shows size, version and date, and highlights the visitor's OS. With no release, offline, or rate-limited, every link falls back to the Releases page with an honest status line. The matrix table now explains how each build updates and rolls back. Section 07's local-only email form (which sent nothing) was replaced by real follow options: Releases Atom feed, GitHub Watch and CHANGELOG. FAQ wording now matches the default-on, anonymous daily update check. Canonical URL `https://xen.solarquack.in/`. Launch video re-encoded (H.264 CRF 26, 31 MB to 7.3 MB) to fit Cloudflare Pages' 25 MiB file limit. Verified over HTTP: G2, G3, G4, G8 (match), G10, G11, G13 passed. The one console 404 is the GitHub API reporting no release yet, which the card handles.
