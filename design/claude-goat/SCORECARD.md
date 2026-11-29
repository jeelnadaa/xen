# SCORECARD — Player design (claude-goat)

**Effort:** All-out. **Target:** overall ≥ 9, no line < 8, no open Blocker.

Scores for the prototype come from **independent** evaluators: three reviewers, then two re-scores, each a fresh subagent that never saw the builder's reasoning. Where the builder's view and an evaluator's differed, the evaluator's score is used.

## 1. Prototype (index.html) — independent re-score 2 (RESCORE-2.md)
| Line | Score | Evidence |
|---|---|---|
| Requirements coverage | 8.5 | Every R/X/T/B/S/V row from PLAN.md has a working state. Vote mode and per-action permissions are settings only |
| Visual design | 8.5 | Blue-green Nightswim shell; Cutting Room reads as its own theme; floating island and seek-bar faces |
| Typography | 8 | Mozilla Headline titles and mono numerals hold; a few orphans remain |
| Colour & contrast | 8.5 | All pairs AA or better (contrast.py); 3:1 control borders; high-contrast edges |
| Consistency | 8 | Palette in sync across app, brand page, tokens; tab and toast styles unified |
| Responsiveness | 8 | No overflow 320–1440; phone dock pane; the 768 sync pane is cramped but fits |
| Distinctiveness | 8.5 | Night-pool scenes, people on the seek bar, rising reactions, Xen mark |
| Usability | 8 | All six UX Majors re-tested as fixed (keyboard join, sync, reorder, rebinding, search) |
| Accessibility | 8 | Live regions, aria-invalid, focus kept through every re-render; Space and Enter activate buttons |
| Function / correctness | 8.5 | Resize, rAF leak and menu toggle fixed; 62 tour states with zero errors |
| Performance | 8 | 60 rAF/s with no leak; paused video draws nothing |
| Motion | 8 | 15 motion items with reduced-motion paths |
| Sound | 8 | Off by default, per-event mutes, previews. Not yet heard by a person |
| Handoff readiness | 8 | DESIGN.md, DTCG tokens JSON, licences. About 1,000 px literals and 78 inline styles remain |
| **Overall** | **8.3** | **Target not met: no line < 8 is met, overall ≥ 9 is not** |

**Automated gates** (`verify_page.py`, 6 widths, surfaces = match): G2 layout, G3 contrast, G4 operability, G8 surfaces, G10 reduced motion, G11 no autoplay audio and G13 MWG all **Passed**. Console errors: 0.

## 2. Launch film "Through the Letters / Choir" (video/xen-launch-*.mp4)
Builder's score. It has **not** been independently re-scored yet. Replaces "Party Lines", which the owner rejected.

| Line | Score | Evidence |
|---|---|---|
| Brief fit (real kinetic type, real transitions, Xen name, no nasty cut) | 9 | Per-glyph width/weight/baseline choreography; 5 continuous dives through letters; desync → lock throughout; ending locks without an empty frame |
| Product truth | 9 | About 72% real 2× UI captures; no invented features, URLs or prices |
| Kinetic energy | 9 | QA energy 24.5–28.1 (floor 15) |
| Custom typography | 9 | Original Xen lettering with dive doors; Mozilla Headline variable choreography |
| Craft / QA | 8.5 | All measured checks pass ×3. Tight display leading triggers mechanical overlap flags (visually checked) |
| Sound | 7 | Four-voices score, mastered. Not yet heard by a person |
| **Overall** | **8.8** | |

## 3. What would close the gap to 9
1. **Prototype handoff:** move the remaining px literals into spacing and size tokens, and the 78 inline styles into classes.
2. **Small-screen polish:**
   - Keep phone toasts off the party header.
   - Stack the Sync A and B cards below about 340 px.
   - Hint that the settings section list scrolls sideways.
   - Make tour items open panels rather than toggle them.
3. **Listen to the film's score and the UI sounds,** then run an independent re-score of the film.

## 4. Attribution
| Source | Decisions |
|---|---|
| **User** | All-out effort; direction B Nightswim plus a Cutting Room colour theme; squarish pills; dark-first with light; every extra (sound, brand, video); film type (35 s reveal); no voice; film direction C with A's hook; "fast but not too fast, kinetic, custom type, fluid, all of it" |
| **DENT** | Process: questions, plan audit, directions, gates G1–G13, motion floor, surfaces at Match, three evaluators plus re-scores, video kit, QA thresholds, originality guard |
| **MWG** | Native dialog with closedby and a fallback; popover menus and toasts; styled range, switch and select; the color-scheme meta toggle; drag-and-drop by moving real DOM nodes; IME-safe Enter; reduced motion; progress |
| **Agent judgment** | Concepts (Nightswim, Party Lines), the custom wordmark, seek-bar faces, the sync and Xen flows, all copy, the token values, the person-line signature and band wipes |
| **Override** | Teaser and film rendered at 30 fps rather than the kit's 60, to spare the owner's machine; logged in DESIGN.md |
