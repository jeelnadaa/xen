# DESIGN.md · Xen landing page (v2, Nightswim)

**Status:** Draft, built 2026-11-29 with DENT (`/dent:dent` → create, landing-page recipe). Replaces v1 "Signal Matrix", archived at `design/landing-v1-signal-matrix/`.
**Deploy:** Cloudflare Pages, build output `landing/`, domain `xen.solarquack.in` (see `README.md`).

## 1. Brief
- **Product:** Xen, a free open-source video player for Windows, macOS and Linux.
- **The one action:** download from `github.com/jeelnadaa/xen/releases`.
- **Audience:** people who watch series and films on a computer and care how motion and picture look; their friends who join watch parties.
- **Main doubt:** "Is this better than the player I already have, and is it safe and free?"
- **Proof that exists:** open source, real UI design, specific mechanisms. No users, ratings or quotes exist, so none are shown.

## 2. Why v1 was replaced
v1 looked like a broadcast control room (emerald on carbon, WebGL shader stage, ticker, command palette, UI sound, three "labs"). Problems: it didn't look like the app, led with mechanisms instead of outcomes, crowded every section with widgets, and showed performance targets that read like measured numbers. v2 matches the app's Nightswim design, leads with one clear promise, and proves each claim with a picture or a demo.

## 3. Direction
- **Concept:** Nightswim. A night lake: deep blue-green water, a moon, a lantern drifting across, friends floating at the same pace.
- **Mood:** calm, exact, together. **Anti-words:** gamer-RGB, corporate.
- **Category cliché:** a dark page with a purple/blue glow, a tilted fake player and a grid of icon cards. **Divergence:** the colour comes from the product (pool teal plus coral for people), a condensed display face, and a live demo in place of a mockup.
- **Signature:** the hero canvas. One scene, split down the middle: the left half updates 24 times a second, the right at the display's refresh rate. The difference frame generation makes is visible in two seconds.

## 4. Tokens
Same values as the app (`design/claude-goat/DESIGN.md` §2): bg `#0B1A1D`, surface `#10252A`, raised `#153036`, border `#1A3A41` / strong `#4F7B85`, text `#F6FAFC`, muted `#A2B6BA` (7.5:1), accent `#4FD1C5` on `#111619` (9.8:1), coral `#ED8063` for people. Radius 6 / 10 / 12 / 20. Motion: fast 160, base 240, slow 380, scene 640 ms, `--ease-swim`, `--ease-out`.

**Type:** Mozilla Headline at 78% width, bold (display) · Mozilla Text (UI) · Spline Sans Mono (numbers, labels). Self-hosted WOFF, all SIL OFL 1.1. The app design names Satoshi for UI; the site and the app use Mozilla Text instead because Satoshi's licence doesn't clearly allow redistribution (**Override**, logged).

## 5. Sections (composition differs per section)
| # | Section | Composition |
|---|---|---|
| 1 | Hero | Asymmetric split: promise + CTAs left, live 24-vs-display-rate canvas right |
| 2 | The player | Full-width real UI with numbered pins, notes as a 4-column list |
| 3 | Frame generation | Sticky explanation left, ledger of tiers T0 to T3 right, with what each needs |
| 4 | Upscaling | Full-width before/after slider, preset definition list |
| 5 | Series | Three numbered steps in a row, offset screenshot |
| 6 | Subtitles | Mirrored split: screenshot left, text right |
| 7 | Watch parties | Warm coral band, numbered steps beside the party screenshot, honest CGNAT note |
| 8 | Download | Live release card from the GitHub API, the visitor's OS highlighted |
| 9 | FAQ | Exclusive `<details name>` accordion |
| 10 | Close | One line, the same primary CTA |

## 6. Motion
| ID | Moment | Purpose |
|---|---|---|
| M1 | Hero lines rise in sequence, demo surfaces from blur | Arrival |
| M2 | Canvas demo (pausable, sleeps offscreen and in hidden tabs) | The product's core idea, shown |
| M3 | Screenshots wipe in from the right (scroll-driven) | Reveal the product |
| M4 | Ledger rows, steps and presets rise as they enter | Reading order |
| M5 | Upscaling compare grows in | Focus on the demo |
| M6 | Pins ripple twice when the shot arrives | Point at the annotations |
| M7 | FAQ answers open with height + fade | State change |
| M8 | Header gains a hairline after scrolling | Orientation |
| M9 | Button lift and press, nav underline grows | Feedback |

All motion sits inside `prefers-reduced-motion: no-preference`. With reduced motion the demo starts paused on a still frame and everything is visible immediately. Scroll-driven effects are progressive enhancement behind `@supports`.

## 7. Built-in surfaces: Match
Range sliders (WebKit and Firefox pseudo-elements), focus rings, selection, caret, scrollbar colour with a high-contrast variant, disclosure markers. No `title` tooltips.

## 8. Honesty
- No user counts, ratings, quotes or logos.
- The hero demo and the upscaling comparison are labelled as illustrations.
- Screens come from the app's design (fictional sample content), which the footer says.
- Limits are stated: CGNAT, unsigned builds, which tiers need extra modules.

## 9. Assets and licences
| Asset | Source | Licence |
|---|---|---|
| Mozilla Headline, Mozilla Text, Spline Sans Mono | google/fonts, instanced with fontTools | SIL OFL 1.1 (`assets/fonts/OFL.txt`) |
| UI screens, app icon, favicon, OG image | `design/claude-goat/` (original, made for Xen) | Project's own |
| Upscaling comparison | Made from the Tidewater frame with Pillow (bilinear vs Lanczos + unsharp mask) | Project's own |

## 10. Web platform (Modern Web Guidance, offline snapshot)
`accordion` (exclusive `<details name>` + toggle fallback, `::details-content`), `slider` (separate vendor pseudo-element rules), `scroll-entry-exit-effects` (`view()` behind `@supports`, transform and opacity only), `optimize-image-priority` (no lazy LCP; below-the-fold images lazy without `fetchpriority`), `deprioritize-background-fetches` (checked; the release fetch is the section's content, so it keeps default priority).

## 11. Changelog
- 2026-11-29: v2 built from scratch. Verified: overflow 320–1440 px, contrast, operability, reduced motion, surfaces, MWG mechanical checks all passed.
