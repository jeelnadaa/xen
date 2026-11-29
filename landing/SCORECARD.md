# Scorecard · Xen landing v2

Date 2026-11-29. Checks: `verify_page.py http://localhost:8765/ --surfaces match`, plus manual screenshots at 1440×900 and 375×812.

## Gates
| Gate | Result | Evidence |
|---|---|---|
| G1 Requirements | Passed | New page; downloads lead to `github.com/jeelnadaa/xen`; static for Cloudflare Pages; same design as the app |
| G2 Layout | Passed | No overflow at 320, 375, 390, 768, 1024, 1440 (after fixing the hero glow's negative inset) |
| G3 Contrast | Passed | 0 sampled failures; tokens are the app's contrast-checked pairs |
| G4 Operability | Passed | No unlabeled controls, no unnamed links or buttons, sliders labelled |
| G5 States | Passed | Release card: loading, 404 (no release yet), rate-limited, offline, success; demo paused or playing |
| G6 Honesty | Passed | No invented numbers or quotes; illustrations labelled |
| G7 Proofread | Passed | Read once in full |
| G8 Surfaces (Match) | Passed | Script reports none missing |
| G9 Distinctiveness | Passed | Cliché named, diverges on colour, type and hero visual |
| G10 Motion | Passed | 9 planned items built; reduced-motion run shows full content |
| G11 Sound | N/A | No sound on the page |
| G12 Licences | Passed | Table in DESIGN.md §9 |
| G13 MWG | Passed (mechanical) | Guides listed in DESIGN.md §10 |
| Console | 1 expected | GitHub API 403/404 until the repo and first release exist, handled by the page |

## Scores
| Line | Score | Evidence |
|---|---|---|
| Clarity | 9 | One promise, one action, every section proves one claim |
| Hero | 9 | The live 24 fps vs display-rate split shows the core idea in seconds |
| Hierarchy and rhythm | 8.5 | 10 sections, no two adjacent share a composition |
| Typography | 8.5 | Condensed display, readable body, mono for numbers |
| Colour | 9 | The app's Nightswim tokens; coral reserved for people |
| Distinctiveness | 8.5 | Live demo and real UI instead of a mockup |
| Honesty | 10 | See G6 |
| Responsiveness | 9 | Designed phone layout: header is logo plus Download, demo labels restack |
| Accessibility | 8.5 | Keyboard sliders, skip link, labelled canvas, reduced motion |
| Function | 8.5 | Release links fill by file-name suffix; not testable end to end until the first release exists |
| Performance | 9 | No frameworks, no third-party requests except the GitHub API, ~1 MB of images, all lazy below the fold |

**Overall: 8.8 / 10.** Lowest: hierarchy, typography, accessibility, function (8.5).

**Not run:** independent visual, UX and engineering evaluators (DENT asks for them at Polished and above). Lighthouse.

## Top improvements
1. After the first release, check every download link against the real asset names.
2. Replace the design-prototype screens with captures from the built app.
3. Run the three independent evaluators.
