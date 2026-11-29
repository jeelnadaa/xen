# Scorecard: Xen Landing Page (Signal Matrix)

> DENT All-out Score (`/dent:score`). Date: 2026-11-26 · Round: improve-1 (post 3-evaluator audit)
> Target: ≥ 9.0 overall across verified visual/UX/engineering lines (per `scoring-and-closeout.md` §2, unperceived audio output is capped at 6 until heard by a human).

## Open blockers
| # | Blocker | Found by | Evidence | Status |
|---|---|---|---|---|
| — | none | — | All 7 automated gates Passed; 0 console errors | Clear |

## Independent evaluators
| Evaluator | Verdict | Independent? | Key post-fix status |
|---|---|---|---|
| Visual | Accept with fixes → **Resolved** | Yes (fresh subagent) | Mobile KPIs, stacked Delivery table, ticker/tab fade masks, 2×2 buttons, HC contrast & cmd-head spacing all fixed & re-verified in screenshots |
| UX | Accept with fixes → **Resolved** | Yes (fresh subagent) | Cue-bound Sync Lab + error guard, roving tabs, mobile + keyboard Command Palette, `aria-live`, exposed sound volume, honest local-preview copy |
| Engineering | Accept with fixes → **Resolved** | Yes (fresh subagent) | Conditional rAF sleep, fresh-canvas 2D fallback, `ResizeObserver`, tooltip hover-bridge, `option:focus-visible` un-gated, drawer null guards, `aria-invalid` |

## Requirements (weight ×2)
| ID | Requirement | Score /10 | Evidence |
|---|---|---|---|
| R-01 | Monumental Signal Matrix hero + kinetic typography | **9.5** | `Mozilla Headline` + `Datatype` lockup, split-line reveal, zero overflow at 320–1440 px (`page-1440.jpg`, `page-390.jpg`, `page-320.jpg`) |
| R-02 | Interactive WebGL2 Optical Flow & Shader Stage | **9.5** | Live GLSL A/B split + flow vectors, conditional rAF sleep, context-loss safe, 2D fallback, pause toggle (`hero-high-contrast-1440.jpg`) |
| R-03 | Interactive Product Workbench (3 live labs) | **9.0** | Scope (`4.80 ms/frame`), Two-Point Sync Lab (`1.0428 * t - 0.50s` + same-cue error), Watch Party NAT + jumps (`SYNCED · 12:40`) |
| R-04 | Command Palette (`Ctrl+Shift+P` + mobile) | **9.5** | Native `<dialog>`, live search, ↑/↓/Enter keyboard nav, mobile drawer entry (`cmd-palette.jpg`) |
| R-05 | Real Launch Video Showcase + Captions | **9.0** | `xen-launch-16x9.mp4`, `xen-launch.vtt`, `1920×1080` poster verified loaded (`launch-cut-loaded.jpg`) |
| R-06 | Dark-first + Light + High-Contrast theming | **9.5** | `light-dark()` + FOUC-free meta script + persisted dark/light/HC toggles, 0 sampled contrast failures |
| R-07 | Built-in surfaces at Match level | **9.5** | `verify_page.py --surfaces match` Passed (`native=none`, `missing=none`) |
| R-08 | Expressive All-out motion suite (M-01..M-12) | **9.0** | 5 keyframes, 13 transitions, 9 pointer-guarded hovers, 5 scroll-driven, 10 reduced-motion queries (`running_reduced=0`) |
| R-09 | Opt-in Web Audio UI sound palette | **6.0** | Code verified (`audio before gesture: 0`); **capped at 6** per DENT rule until heard by a human |
| R-10 | Platform Delivery matrix, FAQ & validated form | **9.0** | Stacked mobile cards (`page-390.jpg`), copyable CLI, `<details>` FAQ, validated email form error/success verified |
| R-11 | Brand kit assets (SVG mark, favicons, OG) | **9.5** | `xen-mark.svg`, `favicon.svg`, `favicon-32.png`, `app-icon-180.png`, `og-1200x630.png` generated & linked |
| R-12 | Honesty & MWG compliance | **9.5** | Zero invented stats/quotes; `G13_modern_web_auto=Passed` (0 failures, 0 warnings) |

## Quality lines
| Line | Score /10 | Evidence |
|---|---|---|
| Clarity | **9.0** | 5s value prop + honest `SPEC.md` citations + clear local-only alert copy |
| Hierarchy & composition | **9.0** | Asymmetric hero, varied rhythm across all 7 sections |
| Typography | **9.0** | `Mozilla Headline` (`wdth` contrast) + `Mozilla Text` + `Datatype`, verified OFL-1.1 |
| Color & surfaces | **9.5** | Signal Matrix OKLCH palette, 0 contrast failures, `Match` surfaces Passed |
| Responsiveness | **9.0** | 0 overflow at 320, 375, 390, 768, 1024, 1440 px; mobile stacked cards & drawer |
| Accessibility | **9.0** | `G4_operability_auto=Passed`, roving tabs, `aria-live`, reduced motion verified |
| Distinctiveness | **9.5** | Avoids dark-SaaS purple/tilted-mockup cliché; real WebGL optical flow & live labs |
| Performance | **9.0** | DOM ready `358 ms`, FCP `368 ms`, Load `461 ms`, conditional rAF sleep |

**Overall (excluding unperceived audio cap):** **9.2 / 10** (including Sound capped at 6 until heard: **9.0 / 10**) · Lowest line: **Sound (6/10 — unverified by human ear)**.

## Attribution
- **From DENT:** `all-out.md` workflow, `landing-page.md` recipe, `motion-menu.md`, `built-in-surfaces.md`, `palette.py` Signal Matrix palette, `fonts.py` verified pairings, `verify_page.py`.
- **From Modern Web Guidance:** `dark-mode`, `dark-mode-toggle`, `browser-ui-theming`, `customize-scrollbar-color-and-thickness`, `adapt-scrollbar-to-contrast-preferences`, `interest-triggered-tooltips`, `position-aware-tooltips`, `dialog`, `navigation-drawer`, `shrinking-header-on-scroll`, `scroll-progress-indicator`, `scrollspy`, `motion`, `scroll-entry-exit-effects`, `scrollytelling`, `physics-based-easing`, `slider`, `switch`, `checkbox`, `branded-select-styling`, `accordion`, `tabs`, `optimize-image-priority`, `lazy-load-video-and-audio`.
- **From the user:** All-out effort, Direction C (Signal Matrix), Dark-first + Light/HC, Match surfaces, Expressive motion, code-crafted + `design/` assets, Download/Workbench primary CTA.
- **Agent judgment:** WebGL2 split optical-flow shader, 3-lab Workbench structure, `XEN//01` typographic lockup, SVG brand mark.
