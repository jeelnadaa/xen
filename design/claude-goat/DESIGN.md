# DESIGN.md — Player (with Xen watch parties)

**Status:** Draft, written at All-out effort. It becomes the source of truth once the owner approves it.
**Deliverables:**
- `index.html`: a clickable prototype of the full app. Use the **Design tour** button in the title bar to reach any state.
- `brand/`: the brand kit.
- `video/teaser/`: the launch teaser.
- `PLAN.md`: requirements and plan audit.
- `SCORECARD.md`, `REVIEW.md`: scores and the three reviews.

**Spec:** `../../SPEC.md`.

**Medium note:** HTML is the design medium only. The spec leaves the toolkit to the implementer and asks for something light. Tokens below are plain values, so any native toolkit (Qt/QML, Slint, WinUI, GTK, egui and so on) can use them as-is.

---

## 0. Brief
- **Problem.** Power viewers juggle a player, a subtitle tool, an upscaler and a separate watch-together service. Each one forgets their place, their tracks and their friends.
- **Job to be done.** When I sit down to watch, I want the next episode playing exactly where I left off, looking and sounding the way I like, with friends in step, without setting anything up again.
- **Audience.**
  - Keyboard-first enthusiasts: anime, series and film collectors who care about frame rate, subtitles and HDR.
  - Their friends, who join a party with a code and must never need to understand any of that.
- **Success.**
  - Open → first frame under 0.5 s (spec §14).
  - A guest joins a party in under 30 s using only a code.
  - Two-point subtitle sync done in under 1 min.
  - Zero "where is that setting" support questions, because the palette and settings search answer them.

## 1. Overview
**Concept: Nightswim.** Friends floating in a pool at night: deep blue-green water, ripples of light, everyone drifting together at the same pace.
- **Mood:** calm, exact, together.
- **Anti-words:** gamer-RGB, corporate.

**Category cliché and how we diverge.** Players tend to look like this: neutral grey-black chrome, a full-width bar with a gradient scrim, an orange or red accent, and sharp utility icons. We diverge on four axes:
- **Colour:** blue-green ink, pool accent, coral reserved for people.
- **Layout:** a floating control island, not a docked bar.
- **Type:** condensed Mozilla Headline for titles, mono for every number.
- **Signature motion:** reactions rise like bubbles, faces ride the seek bar, and ripples spread on sync.

**Style move:** off-catalogue style card (Nightswim), with a second colour theme taken from direction C, Cutting Room, at the owner's request. Rounded corners are "little squarish" (10 px), per the owner.

**Signature elements:**
1. The floating control island.
2. Party members' faces riding the seek bar at their real offset.
3. Reactions rising like bubbles over the video.

## 2. Color
All pairs were checked with DENT `contrast.py`. Text is at least 4.5:1, UI boundaries at least 3:1. The video context (control island, OSD, overlays) stays dark in every theme, because those controls sit on the picture.

| Role | Nightswim dark | Nightswim light | Cutting Room dark | Cutting Room light |
|---|---|---|---|---|
| bg | #0B1A1D | #F6FAFC | #151515 | #F9F9F9 |
| surface | #10252A | #FCFEFF | #1E1E1E | #FFFFFF |
| raised | #153036 | #EDF2F5 | #2E2E2E | #F1F1F1 |
| border / strong | #1A3A41 / #4F7B85 | #DEE4E8 / #76828A | #353535 / #6E6E6E | #E3E3E3 / #858585 |
| text / muted | #F6FAFC / #A2B6BA (7.5:1) | #111619 / #555C61 (6.5:1) | #F9F9F9 / #A4A4A4 | #151515 / #5B5B5B |
| accent / on-accent | #4FD1C5 / #111619 (9.8:1) | #136C65 / #FCFEFF (6.2:1) | #44E07A / #151515 (10.6:1) | #117036 / #FFF (6.2:1) |
| second (people) | #ED8063 | #B4482D (5.1:1) | #F5C542 | #8A6A00 |
| ok · warn · bad | #6EDC9A · #F3C969 · #FF8A80 | #1E7A45 · #8A5A00 · #B3261E | same as Nightswim | same as Nightswim |

**Other themes:**
- **OLED black:** bg #000, surface #07090A.
- **High contrast:** white edges on every control, focus #FFE600, accent #5EF2E4.
- **Accent picker:** Coral, Lilac, Sand or Sky, applied in both schemes.

**Status is never colour alone.** The dot shape changes too: circle means in sync, diamond means adjusting, square means out of sync. Text always accompanies it.

## 3. Typography
| Role | Face | Use | Licence |
|---|---|---|---|
| Display | **Mozilla Headline**, 76–80% width, 700 | Home title, panel and dialog titles, episode titles, wordmark | SIL OFL 1.1 |
| UI | **Satoshi** 500/700/900 | Everything else | ITF Free Font Licence (Fontshare). Owner's choice; DENT flags it as common, logged. Confirm redistribution terms before bundling |
| Numbers | **Spline Sans Mono** 500/600 | Timecodes in stats, FPS overlay, config editor, key names, file paths | SIL OFL 1.1 |

**Scale (compact pro, × `--ui-scale`; Large UI = 1.18):** 10.5 · 11.5 · 12.5 · **13.5 body** · 15 · 18 · 24 · 34 · clamp(40–64) display.
- Display tracking is −0.015 em.
- Headings use `text-wrap: balance`.
- All time values use tabular numerals.

## 4. Spacing, layout and grid
- **Grid:** 4 px base. Steps 2 · 4 · 6 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 56.
- **Sizes:** row 32 px, control 32 px. Hit area is 36 px desktop and 44 px for touch or Large UI.
- **Window:** title bar 40 px, then the stage, then an optional dock at `clamp(300px, 28vw, 380px)`.

**Window widths:**

| Width | Layout |
|---|---|
| Under 1000 px | Menu bar trims to File, Playback, Subtitles |
| Under 760 px | Menu moves into the palette. The dock becomes a lower pane under the video, like mobile players |
| Stage under 720 / 480 px | The island drops PiP, prev, the ends-at clock, then speed, next and audio. Those stay reachable via ⋯ and the palette |

- **Control island:** 14 px margin, capped at 1240 px wide on large windows.

## 5. Shape and depth
- **Radius:** 6 (xs, chips) · 8 · 12 · 16 · 20 (island, dialogs) · **pill = 10 px** (owner: "little squarish round").
- **Round shapes:** only avatars and status dots are fully round (people and signals). Thin tracks keep round ends.
- **Elevation:**

| Level | Shadow | Used for |
|---|---|---|
| 1 | 0 1 2 | Small raised items |
| 2 | 0 6 18 | Raised controls |
| 3 | 0 18 48 / .38 | Menus, dialogs, island |

- **Glass:** blur 16 px over video only. "Reduce transparency" and the OS preference both switch it to solid.

## 6. Iconography and imagery
- **Icons:** an original set of about 110 icons, 24 px grid, 1.75 stroke, round caps (`js/icons.js`). Filled glyphs only for play, pause and stop.
- **Imagery:** original code-built scenes (`js/scene.js`):
  - *Tidewater*: night lake, harbour, title and credits.
  - *Low Orbit Diner*, *Paper Lanterns*, *Field Recordings*.

  No third-party imagery anywhere.

## 7. Components (all states built in the prototype)
| Component | Variants | States |
|---|---|---|
| Button | default, accent, ghost, danger; sm, md, lg; with kbd hint | hover, active (scale .97), focus ring 2 px, disabled |
| Icon button / OSC button | round-square 36/44 | hover tint, pressed (accent tint), expanded |
| Seek bar | rail, buffer, fill, chapter gaps, A-B range, party faces, hover thumbnail + time + chapter | focus ring, hover grow, keyboard steps, wheel (Shift = fine) |
| Volume | 0–200%, Boost label over 100% | wheel, keyboard, OSD meter |
| Select | customizable `base-select` with native fallback | open, checked, focus |
| Switch | native `checkbox[switch]` styled | on, off, focus, disabled |
| Segmented | radiogroup | checked, disabled, arrow keys |
| Range | styled native | focus, hover thumb |
| Menu | popover, role=menu, radio/check items, sub-labels, kbd | arrow, Home, End, type-ahead |
| Toast | popover=manual in a named region | info, warn, bad, with actions, person (avatar); pause on hover or focus |
| Dialog | sm, default, wide, palette, settings | light dismiss (closedby + fallback), Esc, autofocus |
| Dock | Playlist, Party, Subtitles tabs | open, closed, phone pane |
| Party badge | faces + count + health, tooltip with ping per person | in sync, adjusting, out of sync |
| Playlist row | thumb, progress, duration, state; gap row; missing row | current, watched, partial, dragging, drop target |
| Chat message | text, reply quote, reactions, timestamp links, system line | hover actions, typing, unread |

## 7b. Built-in surfaces — **Match**
Styled to match the design:
- tooltips (hoverable, Esc, with shortcut),
- scrollbars (colour only; width stays auto in main regions, thin only in small popups),
- sliders, switches, checkboxes, radios and selects,
- progress, selection, caret, placeholder and autofill,
- disclosure markers, dialog backdrops, forced colors.

Verified: `verify_page.py --surfaces match` passed.

## 8. Motion
**Tokens:**

| Token | Value |
|---|---|
| Durations | instant 90 · fast 160 · base 240 · slow 380 · scene 640 ms |
| `--ease-swim` | Soft spring, about 4% overshoot (arrivals, toggles, panels) |
| `--ease-out` | Fades and position |
| Linear | Only for progress and countdowns |

| ID | Moment | Purpose |
|---|---|---|
| M1 | Island and title fade out after 2.6 s idle, nudge down 12 px, cursor hides | Clean viewing |
| M2 | Seek and volume OSD pop | Feedback without a dialog |
| M3 | Skip-opening button slides in, with an 8 s drain bar | Time-limited choice is visible |
| M4 | Up-next card with a 5 s ring countdown | Peak-end moment, cancellable |
| M5 | Reactions rise like bubbles, tagged with the person's name | Signature, social presence |
| M6 | Faces glide on the seek bar; lagging people get a dashed outline | Sync made visible |
| M7 | Wait-for-everyone: pending faces bob, ready faces get a tick | Shared waiting |
| M8 | Dock slides in (phone: pane rises) | Spatial continuity |
| M9 | Menus, popovers and dialogs use fade + rise, top-layer exit animations | State change |
| M10 | Palette results stagger in, 18 ms apart | Command-palette choreography |
| M11 | Playlist reorder via View Transitions | Layout continuity |
| M12 | Success burst (join, what's new) | Celebratory moment |
| M13 | Home caustics: slow drifting light lines | Ambient Nightswim signature |
| M14 | Skeleton shimmer for subtitle search; progress for burn-in and Whisper | Loading feedback |
| M15 | FPS overlay numbers smoothed and updated every 0.5 s; frame-pacing graph live | Data motion |

**Reduced motion:**
- Every keyframe sits inside `prefers-reduced-motion: no-preference`.
- Bubbles fade in place, the lobby spinner slows, and the caustics draw one still frame.
- Nothing essential depends on motion.

## 8b. Sound, video
**UI sound (`js/sound.js`):**
- Synthesised with Web Audio: original and file-free.
- **Off by default.** No AudioContext exists until the owner turns sound on.
- Mute groups: join, chat, reaction, sync, error, UI. Also a volume control, and Do Not Disturb (party).
- Repeat limits: chat once per 0.9 s, others once per 0.25 s.

| Event | Sound |
|---|---|
| Someone joins / leaves | Rising / falling soft bell |
| Chat | Water droplet |
| Reaction | Bubble pop |
| Everyone in sync | Soft major chord |
| Error | Muted low thud |
| Tick, screenshot | Tiny clicks |

Every sound also has an on-screen equivalent. Previews are in Settings › Interface and on the brand page.

**Launch teaser (`video/teaser/`):**
- 24 s at 30 fps, 16:9 and 9:16.
- Code-built with DENT video-kit using the prototype's own scenes and tokens.
- Original beat-locked score (`score.py`, −14 LUFS).
- Captions in `teaser.srt` and `teaser.vtt`. Labelled "Design concept" on the end card.

## 8c. Licences
| Asset | Source | Licence |
|---|---|---|
| Satoshi | Fontshare (Indian Type Foundry) | ITF Free Font Licence. Free for commercial use; confirm redistribution in an app bundle |
| Mozilla Headline, Spline Sans Mono | Google Fonts | SIL OFL 1.1 |
| Icons, illustrations, film scenes, app icon, Xen mark | Original, made for this project | Owner's |
| UI sounds, teaser music and SFX | Synthesised in code (DENT `score.py`, `sound.js`) | Owner's, no samples |
| DENT video-kit scripts (`render.py`, `score.py`, `techniques.js`) | DENT | Apache 2.0 |

## 9. Patterns and screens
Every state below is reachable from the **Design tour**.

- **Home:**
  - first run with the restore-session banner,
  - continue watching (with a party card),
  - recent files (including a missing drive),
  - drag-and-drop target.
- **Player:**
  - playing and idle,
  - paused with a resume toast,
  - skip opening, up next, seek hover,
  - volume boost, A-B loop,
  - hide everything, PiP, audio-only,
  - info panel (I), go to time.
- **Picture:** quick panel (6 upscaling presets with GPU load, frame generation tier/mode/content/flow), A/B split, FPS overlay (minimal / standard / detailed), step-down notice.
- **Playlist:** detected series, season progress, gap marker, drag and keyboard reorder, sort, end-of-file behaviour, save.
- **Subtitles:**
  - style with live preview, dual tracks, delays and presets,
  - **two-point sync** (A/B marks, linear formula, drift detection, sanity warning, original/synced preview, undo/redo, three apply options),
  - online search (skeleton, results with match type, fps warning, offline error),
  - tools (convert, soft mux, burn-in with progress, ETA and cancel, Whisper).
- **Xen:**
  - empty panel, start party (sync / stream, upload estimate, IP notice),
  - connection check (reachable / CGNAT with tunnel and relay fallbacks),
  - invite (code, link, fingerprint, regenerate),
  - join (code validation, preview with file-match check, nickname and colour, host-approval lobby, success),
  - party panel (chat with replies, reactions, timestamp links, typing, system lines; people with sync status and moderation; queue),
  - badge with ping, attribution toasts, wait-for-everyone, file mismatch, reconnecting, end/transfer.
- **Tools:**
  - command palette (fuzzy, grouped, shortcuts),
  - settings (14 groups, search with hits per group, Advanced folds, per-setting reset, theme cards, accent, Large UI, reduce transparency, RTL, sounds, keybindings with capture and conflicts, modules, hardware, raw config with line error),
  - open link (resolve, quality list, sign-in error), history (incognito), update, what's new, logs.
- **Errors:** hardware-decode fallback (mutable), damaged file, frame-generation worker restart, audio device unplugged.

## 10. Content and voice
- **Voice:** calm, plain, specific. Name what happened, then the next step. Name people in parties ("Ria paused").
- **No blame, no codes:** "Hardware decoding failed for this file, using CPU. Playback continues."
- **Placeholders:** all titles, people and dialogue are fictional and original. No real people, no invented stats or proof.

## 11. Accessibility
- **Keyboard and labels:** full keyboard path, visible 2 px focus ring, labels on every control, names on every icon button. Shortcuts are exposed via `aria-keyshortcuts`.
- **Announcements:** live announcements use `ariaNotify` with a fallback. The toast region is named.
- **Tabs and widgets:** native dialogs. Tabs and radios use arrow keys. The seek bar is a native range with `aria-valuetext` ("16:42 of 40:52, Part A").
- **Viewing preferences:** Large UI (44 px targets), high contrast, forced colors, reduced motion and reduced transparency are all honoured. RTL preview is available.

## 11b. Web platform (Modern Web Guidance)
**Guides used:**
- dialog
- light-dismiss-a-dialog (closedby + click-outside fallback)
- persistent-toast-notifications (popover=manual, named region, ariaNotify)
- slider (vendor pseudo-elements in separate rules, synced `--control-value`)
- switch
- branded-select-styling (`@supports (appearance: base-select)`)
- progress
- dark-mode-toggle (`<meta name=color-scheme>`, stored override applied before paint, storage-event sync)
- drag-and-drop (move real DOM nodes plus keyboard alternative)
- ime-safe-enter-submit
- interest-triggered-tooltips (hoverable, Esc, no focus move)
- motion (no global kill switch, flash limits)
- menu

**Support policy (prototype):** evergreen browsers. Newly available features (`base-select`, `closedby`, `field-sizing`, View Transitions) are used only behind feature detection, with working fallbacks.

## 12. Tokens
The source is `css/tokens.css`, in three tiers: primitives → semantic `light-dark()` pairs → component tokens (tooltip, scrollbar, range, selection, caret).

## 13. Decision log
| Decision | Choice | Why | Source |
|---|---|---|---|
| Effort | All-out | Asked ("go all out") | User |
| Direction | B Nightswim + Cutting Room colour theme | Picked from three rendered directions | User |
| Theme set | Dark-first + light, OLED, high contrast, accent | Spec §11, user's answer | User + Spec |
| Pills | 10 px squircle, 6 px chips | "change the radius of pills to little squarish round" | User |
| Surfaces | Match | Answer | User |
| Fonts | Satoshi + Mozilla Headline + Spline Sans Mono | User likes Satoshi; display and mono keep it distinct | User + DENT typography §0 |
| Surfaces tint | Deep blue-green, not graphite | Visual reviewer: the UI didn't carry the concept | Independent review |
| Island | Floating, translucent, capped 1240 px | Signature; avoids the docked-bar cliché | Agent judgment |
| Controls over video | Always dark | Legibility on picture in every theme | Agent judgment |
| Status | Shape + colour + text | Never colour alone | DENT §5 |
| Phone layout | Video on top, panel below | Panel must not cover the picture | Independent review |
| Teaser fps | 30, no motion blur | Owner's machine was busy; slow, calm film | Agent judgment (Override of the kit's 60 fps default) |
| Sound | Synthesised, off by default | Answer + DENT never-autoplay rule | User + DENT |

## 14. Changelog
- 2026-11-22: Directions A/B/C rendered; B chosen with a Cutting Room theme; prototype, brand kit and sounds built.
- 2026-11-22: Pills made squarish (owner).
- 2026-11-23: Visual review fixes: blue-green surfaces, 3:1 control borders, subtitle panel rows, toast placement, credits, phone dock, tier labels, high-contrast edges. Teaser rendered.
- 2026-11-23: Engineering and UX review fixes; two independent re-scores (7.7 → 8.3). Tokens exported as DTCG JSON.
- 2026-11-23: Launch film remade as "Party Lines" (35 s reveal, 16:9 / 9:16 / 1:1), all QA checks pass; the 24 s teaser is superseded.
- 2026-11-24: Product renamed Player → Xen across the prototype and brand. New launch film "Through the Letters / Choir" (26 s, 60 fps, 16:9 / 9:16 / 1:1) replaces Party Lines; all video QA passes.
