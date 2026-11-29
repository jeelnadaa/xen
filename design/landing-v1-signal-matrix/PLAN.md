# Implementation Plan: Xen Landing Page (Signal Matrix)

> Depth: Advanced · Effort: All-out · Date: 2026-11-26
> Spec source: `../SPEC.md`

## 1. Objective
- **Goal:** Build an All-out, studio-grade landing page for **Xen** (an mpv-class, GPU-first video player with series-aware playback, two-point subtitle sync, shader/AI frame generation, and zero-server P2P watch parties) in `landing/`.
- **User problem:** Power video viewers juggle disconnected players, subtitle sync utilities, upscalers, and fragile web watch-party rooms; they need immediate proof that Xen unifies these without Electron bloat, accounts, or telemetry.
- **Expected outcome:** Visitors immediately understand Xen's speed and architecture within 5 seconds, experience its optical flow, subtitle math, and watch-party sync interactively in-browser, and reach the platform download/CLI build matrix or release notification form.

## 2. Scope
### Included
- `landing/index.html` — full responsive landing page across 320–1920 px
- `landing/css/tokens.css`, `landing/css/base.css`, `landing/css/main.css`
- `landing/js/sound.js`, `landing/js/webgl-stage.js`, `landing/js/demos.js`, `landing/js/motion-and-surfaces.js`
- `landing/assets/` — SVG brand lockup, favicons, 1200×630 OG image, copied real video `xen-launch-16x9.mp4` + `.vtt` + poster + real cinema stills (`afterlight.jpg`, `cloudline.jpg`, `dolomites.jpg`, `stillwater.jpg`)
- `landing/DESIGN.md`, `landing/REVIEW.md`, `landing/SCORECARD.md`

### Excluded
- Backend release server or binary compilation (release/installer links present honest spec status & CLI/build paths rather than fake download counts or broken binary URLs).
- Invented user counts, testimonials, press logos, or ratings.

## 3. Existing system (facts)
- **Framework / build:** Pure modern static HTML5, layered CSS, and ES module JavaScript (zero runtime bloat, matching Xen's lightness ethos).
- **Fonts:** `Mozilla Headline` (OFL-1.1), `Mozilla Text` (OFL-1.1), `Datatype` (OFL-1.1) — verified fresh via `scripts/fonts.py check`.
- **Assets:** `xen-launch-16x9.mp4`, `xen-launch.vtt`, `xen-launch-thumbnail.jpg` (1920×1080), and 4 stills (`836×470`) copied from `../design/` into `landing/assets/`.
- **Confirmed:** Effort = All-out; Direction = **Direction C: Signal Matrix**; Mode = Dark-first + Light & High-Contrast toggles; Surfaces = Match my design everywhere; Motion = Full All-out suite at Expressive intensity; Media = Code-crafted + `design/` assets + free open fonts; Primary CTA = Download + Interactive Spec Playground.
- **Assumed:** Public GitHub repository URL is not yet assigned, so release buttons target the interactive `#download` platform matrix and offer a clearly labeled release-alert form.
- **Unknown:** Final hosted canonical domain (used relative `./` and honest placeholder canonical tag ready for domain swap).

## 4. Requirements
| ID | Requirement | Priority | Acceptance criterion (observable) |
|---|---|---|---|
| R-01 | Monumental Signal Matrix hero + custom kinetic typography | Must | `Mozilla Headline` condensed lockup (`wdth` contrast), split-line reveal, outcome headline, primary CTA (`Get Xen`), secondary CTA (`Try Sync Lab`), zero overflow at 320–1920 px |
| R-02 | Interactive WebGL2 Optical Flow & Shader Stage | Must | Real-time WebGL2 canvas with pointer flow vectors, A/B `24fps vs 144fps` split divider, pause toggle (>5s motion rule), FPS telemetry overlay, and 2D/reduced-motion fallback |
| R-03 | Interactive Product Workbench (3 live labs) | Must | Working keyboard-accessible tabs for (1) Upscaling & Frame-Gen Scope, (2) Two-Point Subtitle Sync Lab (`a*t+b` math), (3) Xen P2P Watch Party Simulator |
| R-04 | Command Palette (`Ctrl+Shift+P` / button) | Must | Native `<dialog>` modal with live fuzzy filtering over real `SPEC.md` commands and executable actions |
| R-05 | Real Launch Video Showcase + Captions | Must | `<video loading="lazy" width="1920" height="1080">` with `xen-launch-16x9.mp4`, poster, `xen-launch.vtt` captions track, and expandable transcript `<details>` |
| R-06 | Dark-first + Light + High-Contrast theming | Must | `<meta name="color-scheme">` + FOUC-free inline script + persistent toggle + `light-dark()` tokens passing ≥ 4.5:1 text and ≥ 3:1 UI contrast in all themes |
| R-07 | Built-in surfaces at Match level | Must | Custom tooltips (`popover="hint"` + `interestfor`), `scrollbar-color` (+ fallback & `prefers-contrast`), custom range sliders, switches, checkboxes, customizable `<select>`, selection & caret, autofill & validation |
| R-08 | Expressive All-out motion suite (M-01..M-12) | Must | Hero choreography, scrubbed scroll story, scroll progress bar, shrinking header, varied section reveals, magnetic hover/spotlight (pointer-only), animated SVG oscillograph, reduced-motion instant states |
| R-09 | Opt-in Web Audio UI sound palette | Must | Off by default, zero audio before gesture, mute/volume controls, visual status feedback, synthesized harmonic lock/tick/click cues |
| R-10 | Platform delivery matrix, FAQ, & validated alert form | Must | OS switcher (`Windows`/`macOS`/`Linux`), copyable CLI snippet, `<details>` FAQ accordion, validated email form with loading/success/error states and no fake names |
| R-11 | Brand kit assets (SVG mark, favicons, 1200×630 OG) | Must | `xen-mark.svg`, `favicon.svg`, `favicon-32.png`, `app-icon-180.png`, `og-1200x630.png` generated and linked in `<head>` |
| R-12 | Honesty & MWG compliance | Must | Zero invented numbers/logos/quotes; all retrieved MWG rules & fallbacks verified |

## 5. Creative direction (Signal Matrix)
- **Concept sentence:** A live broadcast master-control wall — deep ocean-carbon glass, oscillating frame-pacing scopes, optical flow vectors, and laser-etched vector telemetry.
- **Mood / anti-words:** surgical, electric, hyper-responsive · not pastel wellness, not decorative SaaS bloat.
- **Category cliché & divergence:** Avoids pure `#000`/zinc-grey player chrome, violet-blue gradient hero orbs, Inter typography, and 3 equal feature cards; diverges via ocean-carbon tinted neutrals (`#111619`), phosphor-emerald (`#2EE69A`) + signal-gold (`#D09820`), condensed `Mozilla Headline` + `Datatype` mono, and real interactive WebGL/sync tools.
- **Style move:** Bend **Dark Tech** (replace violet glow and tilted static mockups with phosphor-emerald telemetry, live WebGL optical flow, and `light-dark()` multi-theme precision).
- **Signature elements:** Pointer-driven WebGL Optical Flow & A/B Shader Stage + live Frame-Pacing Oscillograph + `Ctrl+Shift+P` Command Palette.

## 6. Technical strategy & Modern Web Guidance
- **Browser support policy:** Baseline Widely Available + progressive enhancement & feature-detected fallbacks for Newly Available/Limited features (`@supports`, `CSS.supports()`, `Object.hasOwn()`).
- **MWG guides retrieved & mapped:**
  - `dark-mode`, `dark-mode-toggle`, `browser-ui-theming`, `customize-scrollbar-color-and-thickness`, `adapt-scrollbar-to-contrast-preferences` → theme meta/script, `light-dark()` with `prefers-color-scheme` fallback, `scrollbar-color` + `@supports not (scrollbar-color: auto)` WebKit fallback, `@media (prefers-contrast: more)`.
  - `interest-triggered-tooltips`, `position-aware-tooltips` → `popover="hint"` + `interestfor` + explicit ARIA description/expanded wiring + `beforetoggle` toggletip fallback; zero `title` attributes!
  - `dialog`, `navigation-drawer`, `shrinking-header-on-scroll`, `scroll-progress-indicator`, `scrollspy` → native `<dialog>` modals (no redundant `role="dialog"` / `aria-modal`, `overscroll-behavior: contain` on `:modal` and `::backdrop`), scroll-snap swipe `<dialog>` mobile drawer with `IntersectionObserver`, scroll-driven header & progress bar with scroll-listener fallbacks, `scroll-target-group: auto` + `:target-current` + `IntersectionObserver` fallback + `aria-current`.
  - `motion`, `scroll-entry-exit-effects`, `scrollytelling`, `physics-based-easing` → opt-in `@media (prefers-reduced-motion: no-preference)` per component (never global `*` kill switch), compositor-only `transform`/`opacity`/`clip-path`, `linear()` spring curve with `cubic-bezier` fallback, CSS `view()`/`scroll()` gated by `@supports ((animation-timeline: view()) and (animation-range: entry))` + `IntersectionObserver` fallback.
  - `slider`, `switch`, `checkbox`, `branded-select-styling`, `accordion`, `tabs` → native `<input type="range">` with `--control-value` sync, `<input type="checkbox" switch>` + `appearance: none` cross-browser switch styling, `<select>` with `appearance: base-select` progressive enhancement, `<details>`/`::details-content` with `interpolate-size: allow-keywords` and no headings inside `<summary>`, `focusgroup="tablist nomemory"` + standard arrow-key fallback for non-Chromium browsers.
  - `optimize-image-priority`, `lazy-load-video-and-audio` → `fetchpriority="high"` (never `loading="lazy"`) on hero LCP frame; `loading="lazy"` + `preload="metadata"` + explicit `width`/`height` on below-the-fold `<video>`.

## 7. Motion Plan (Expressive, All-out floor)
| M-ID | Category | Element | Trigger | Effect | Duration / Easing | Reduced motion | Tech |
|---|---|---|---|---|---|---|---|
| M-01 | Hero entrance | Headline split lines, subhead, CTAs | Load | Clip-mask rise + opacity, 70 ms stagger | 650 ms `cubic-bezier(.16,1,.3,1)` | Instant visible | CSS keyframes |
| M-02 | Motion graphics | Hero WebGL2 Optical Flow & Shader Stage | Continuous + pointer | Flow vectors + A/B split beam + pause button | 60 fps rAF, paused offscreen | Static frame + grid | WebGL2 / 2D fallback |
| M-03 | Kinetic type | Ticker band & variable `wdth` pulse | Continuous / hover | Smooth horizontal marquee + pause toggle | 28 s linear loop | Paused static grid | CSS transform |
| M-04 | Scroll progress | Top signal hairline bar | Scroll | `scaleX(0→1)` | `scroll()` scrubbed | Static hidden / subtle | CSS `scroll()` + JS fallback |
| M-05 | Header | Top nav bar | Scroll 0–140 px | Condenses height + backdrop opacity | `scroll()` scrubbed | Static compact | CSS `scroll()` + JS fallback |
| M-06 | Scrollytelling | 4-stage pipeline diagram & nodes | Section scroll | Active node highlight + SVG signal pulse | `view()` / `IntersectionObserver` | All visible, step click | CSS `view()` + IO |
| M-07 | Varied reveals | Section headers, cards, workbench | Enter viewport | Clip-wipe (headers), slide-in (steps), scale-up (cards) | 450–600 ms `linear()` spring | Instant visible | IO + CSS |
| M-08 | SVG animation | Frame-pacing oscillograph & waveform | Live interaction | Path draw + live frame-time bars | 320 ms ease-out | Instant snap | SVG / WAAPI |
| M-09 | Hover & pointer | Cards, primary CTAs | Pointer hover | Radial spotlight + subtle 6 px magnetic CTA pull | 180 ms ease-out | Disabled | `@media (hover:hover)` JS |
| M-10 | Micro-interactions | Buttons, switches, sliders, copy | Click / input | Press scale `0.97`, switch thumb slide, copy→check morph | 160 ms spring | Instant color/state | CSS |
| M-11 | Layout / Tabs | Workbench & OS tabs | Tab change | Panel cross-fade + underline slide | 220 ms ease-out | Instant switch | CSS + JS |
| M-12 | Feedback | Waitlist form & toast | Submit / action | Top-layer toast slide-in + error subtle shake | 260 ms spring | Instant appear | Popover + CSS |

## 8. All-out Capability List
| Capability | Default | Status |
|---|---|---|
| Creative directions (3 rendered tiles) | Included | Included (`directions/index.html`, user picked Direction C) |
| Hero / expressive typography | Included | Planned (`Mozilla Headline` + `Mozilla Text` + `Datatype`) |
| UX copy & microcopy | Included | Planned |
| Built-in surfaces at Match | Included | Planned |
| Interface motion (Expressive All-out) | Included | Planned (M-01..M-12) |
| Signature motion-graphics sequence | Included | Planned (WebGL2 Optical Flow + Scrollytelling Oscillograph) |
| Assets (favicons, app icon, OG 1200×630) | Included | Planned |
| Imagery & product visuals | Included | Planned (`design/` real stills + SVG/WebGL) |
| 3D / real-time WebGL | Offer → Included | Planned (Hero WebGL2 Optical Flow stage) |
| UI sound palette (opt-in toggle) | Offer → Included | Planned (`js/sound.js`) |
| Launch video showcase | Offer → Included | Planned (`assets/xen-launch-16x9.mp4` + `.vtt`) |
| Brand kit lockup | Offer → Included | Planned (`assets/xen-mark.svg`) |
| Responsive (320–1920) + Dark/Light/HC | Included | Planned |
| Accessibility deep pass + 3-evaluator review | Included | Planned |
| Score ≥ 9 + Handoff (`DESIGN.md`, `SCORECARD.md`) | Included | Planned |

## 9. Plan Audit
| # | Finding | Severity | Resolution |
|---|---|---|---|
| 1 | `apply-webgl-shaders` MWG guide covers experimental `canvas-html`, not standard WebGL2 | Major | Avoid `canvas-html`; use Baseline Widely Available WebGL2 fragment shader on `<canvas>` with 2D canvas + reduced-motion fallback. |
| 2 | `tabs` MWG guide uses `focusgroup="tablist nomemory"` which is Chromium-only (150+) | Major | Keep `focusgroup="tablist nomemory"` AND include standard `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard roving handler when `focusGroup` is missing. |
| 3 | `interestfor` + `popover="hint"` needs ARIA wiring & non-Chromium fallback | Minor | Include declarative `popover="hint"` + `interestfor`, wire `aria-describedby`/`aria-expanded` on DOM parse, and add lightweight focus/hover fallback for unsupported engines. |
| 4 | `SPEC.md` has no live public download URLs or user counts | Blocker | Never invent download counts or fake stars; label platform outputs honestly as Spec Targets and provide real interactive CLI copy + release-alert form. |

## 10. Definition of Done
- [ ] All R-01..R-12 implemented and verified
- [ ] Zero horizontal overflow at 320, 375, 390, 768, 1024, 1440 px
- [ ] Contrast verified in Dark, Light, and High-Contrast modes
- [ ] All 12 M-IDs verified; reduced-motion pass verified
- [ ] 3 independent reviews (Visual, UX, Engineering) completed in `REVIEW.md`
- [ ] `SCORECARD.md` ≥ 9.0 overall, no line < 8
- [ ] `DESIGN.md` written with full tokens, specs, and license table
