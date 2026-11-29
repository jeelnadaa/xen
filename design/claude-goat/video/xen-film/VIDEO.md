# VIDEO.md — Xen launch film "Through the Letters / Choir"

**Status:** Delivered for owner review. Built from `PLAN.md` (this folder).
**Files** (`design/claude-goat/video/`):
- `xen-launch-16x9.mp4`, `xen-launch-9x16.mp4`, `xen-launch-1x1.mp4` (26 s, 60 fps, with motion blur on dives)
- `xen-launch.srt` / `.vtt`
- `xen-launch-thumbnail.jpg`

**Sources:**
- `composition.html` (deterministic `render(t)`)
- `xen-lettering.js` (custom wordmark with dive doors)
- `timeline.json`
- `score_xen.py` ("four voices" score + SFX)
- `capture.py` (2× real UI captures in `ui/`)
- DENT kit `render.py` / `score.py`

## Requirement check (PLAN.md §3)
| ID | Result | Evidence |
|---|---|---|
| F1 Name is Xen | Pass | Prototype renamed before capture; "Player" appears nowhere in the film, captions or thumbnail |
| F2 Real kinetic type | Pass | Every statement animates per glyph: baseline rise, rotation, `wdth` 75→100, `wght` 260→700 on the lock, width breathing after; plus four colour copies |
| F3 Dive transitions | Pass | 5 dives, all continuous with no empty frame: e-bowl → seek-bar playhead → the 0 of "60" → the o of "who" → an avatar. Each is an exponential constant-speed zoom with motion blur |
| F4 Lock | Pass | X, UI windows, the 24→60, the subtitle line, avatars, "In sync", the wordmark and every statement enter as 4 offset person-colour copies and snap on the beat |
| F5 Pace | Pass | Shortest shot 0.5 s (montage); statements fully locked for ≥ 1.3 s |
| F6 No nasty ending cut | Pass | Montage → full-frame 4-copy split (never empty) → lock into the wordmark; end card fully still from 24.5 s; QA longest frozen hold 0 s outside the end card |
| F7 Product truth | Pass | Real 2× captures from the prototype in 3.7–22.5 s (about 18 s of 26 s, 72%) |
| F8 Custom lettering | Pass | X = two crossing seek tracks with a shared playhead; e crossbar is a seek track; e bowl and n arch are dive doors |
| F9 Three layouts | Pass with one accepted flag | 0 small, clipped, cut, unsafe or rail. The "overlap" flags are lines of tightly leaded display statements whose glyph boxes touch between lines; checked frame by frame at 5.0, 9.5, 12.0 and 15.0 s with no visible collision. Not suppressed with a marker |
| F10 Sound | Measured, not yet heard | −14.3 LUFS, true peak −2.5 dBTP, A/V offset 0 ms. **Owner to listen** |
| F11 QA | Pass ×3 | `video_qa.py --kind trailer`: all measured checks passed. Energy 24.5 / 28.1 / 27.6 (floor 15); 0 frozen; 0 black; captions pass |
| F12 Prototype says Xen | Pass | index.html, js, brand page, OG image, icons |

## Originality guard
None of the following are used:
- the previous films' devices (person-lines, band wipes, water ripples);
- DENT's own devices;
- category clichés: play-button morph, film strip, clapperboard.

The signatures are new: the dive through counters, and the desync → lock.

## Licences
- Fonts: Mozilla Headline and Spline Sans Mono (OFL); Satoshi (ITF FFL), only inside UI captures.
- Lettering, UI, score and SFX: original.
- Kit scripts: DENT, Apache-2.0.
