# REVIEW — Player prototype (Nightswim)

Three **independent** evaluators reviewed the work: visual, UX and engineering. Each ran as a separate subagent in a fresh context, seeing only the request, the plan, the files and the screenshots. None saw the builder's reasoning or self-score.

Full reports: `.dent/review/REVIEW-visual.md`, `REVIEW-ux.md`, `REVIEW-engineering.md`.

| Evaluator | Verdict | Scores given (0–10) |
|---|---|---|
| Visual | Accept with fixes | Visual 7 · Type 7 · Colour 6 · Consistency 7 · Responsive 6 · Distinctive 6 · Polish 5 |
| UX | Accept with fixes | Coverage 8.5 · Usability 7 · Accessibility 6 · Function 7 · Copy 8.5 |
| Engineering | Accept with fixes | Correctness 7 · Code quality 5 · Performance 4 · MWG 7 · Handoff 6 |

None of the three rejected the work. Every Major finding below is fixed and was re-checked. The evidence is in the last column.

## Major findings and what was done

| # | From | Finding | Fix | Evidence |
|---|---|---|---|---|
| V1 | Visual | Surfaces were neutral graphite, so the UI didn't carry the night-pool concept | Nightswim dark is now deep blue-green (bg #0B1A1D, surface #10252A, raised #153036), with muted text and borders re-derived. Cutting Room stays graphite | Screenshot `home_1440`; `contrast.py`: muted 7.5:1, text 13.3:1 |
| V2 | Visual | Ripple lines on home only showed in light | Raised ripple opacity in dark | Screenshot |
| V3 | Visual | Two toggles floated over the subtitle preview | The grid row had collapsed (overflow + aspect-ratio). Now `grid-auto-rows: max-content` and min-height on the preview | Screenshot `3_1_1440` |
| V4 | Visual | Party toast covered the sync pill; code broke mid-word | Toasts centre on the stage below the title row; codes and bold text never wrap | Screenshot |
| V5 | Visual | Up-next card covered the credits | Credits run in the upper two-thirds | Screenshot `1_4_1440` |
| V6 | Visual | At 390 px the subtitles collided with the seek bar | Phones show the video on top and the panel below; subtitles sit above the island | Screenshot `4_9_390` |
| E1 | Eng | The home ripple loop leaked on every theme change (124 → 732 rAF/s) | One loop at a time; paused while the player shows; theme read once per change | `regress.py`: 59 → 59 rAF/s after 6 changes |
| E2 | Eng | Settings focus dropped to `<body>` after arrow keys or reset | Focus restored to the equivalent control | `regress.py` test 4 |
| E3 | Eng | The video redrew every frame while paused | Redraws only when the picture changes; the low-res canvas is resized only when needed | `regress.py`: 0 draws/s paused |
| E4 | Eng | Clicking a menu's trigger reopened the menu | Closing is tracked with the synchronous `beforetoggle` event | `regress.py` test 3 |
| U1 | UX | Join steps lost focus and never ended in a party | Each step focuses its main control. "Start watching" opens the guest view (Ria hosts, you are Sam) | `regress_ux.py` 1a–1e |
| U2 | UX | Two-point sync lost focus | Focus moves to the next logical step (lines → Mark subtitle → B → Apply) | `regress_ux.py` 2a–2b |
| U3 | UX | Keyboard reorder worked only once with motion on | Focus restored inside the view-transition callback | `regress_ux.py` 3 |
| U4 | UX | Rebinding to Space failed and conflicts weren't caught | Space is named; the conflict toast offers Swap and Undo; focus returns to the key | `regress_ux.py` 4 |
| U5 | UX | Settings search missed "theme", "font size", "subtitle delay" | Custom pages are indexed, keywords added, multi-word search; the palette searches individual settings | theme 1 · font size 2 · subtitle delay 1 · sync 6 |
| U6 | UX | Join-code errors were silent for screen readers | Status live region, `aria-invalid`, focus back on the field | `regress_ux.py` 1a |
| U+ | UX (found while fixing U2) | Space and Enter couldn't activate focused buttons while a video was open: the shortcut handler swallowed them | Focused controls now handle Space and Enter themselves | `regress_ux.py` 2a passes |

## Minor findings
**Fixed:**
- Chat shortcuts were blocked by the chat box.
- Ctrl shortcuts fired inside text fields and over dialogs.
- Timers kept running after their panel closed: burn-in job, skip intro.
- Stale dialog results could end a party on Esc.
- The palette stagger replayed on every keystroke.
- Times showed ".10" decimals.
- Reconnect and old-code toasts went stale.
- The upload estimate ignored the max-people setting.
- Sync ran over home with no video.
- The party tab was read as "Party3".
- The wait overlay didn't take focus.
- 12 h and 24 h chat times were mixed.
- Jump lines doubled the time.
- The host's default party name was "Friday at Ria's".
- Frame-gen tier labels wrapped.
- Coral was used on the GPU tag.
- "Now playing" hid the episode title.
- The tab focus ring showed after pointer clicks.
- The people column was misaligned.
- High contrast lacked visible edges.
- The compare divider ran under the island.
- The island spanned edge to edge at 1440.
- The hero headline orphaned "a".

**Not done (known):**
- `app.css` still uses many px literals and inline styles in JS templates. Tokens are the source of truth for handoff (`tokens/player.tokens.json`).
- Menus and tooltips are positioned by JS rather than CSS anchor positioning or `interestfor`. Works everywhere; not the newest pattern.
- Fonts load from Google Fonts and Fontshare, so the prototype needs internet for the right faces.
- Vote mode and per-action permissions are shown as settings only, not as working flows.
- At 390 px tall portrait, the video is letterboxed with black above and below.
