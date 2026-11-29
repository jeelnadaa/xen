# VIDEO.md — Player launch film ("Party Lines", reveal, 35 s)

**Status:** In production (All-out). Replaces the 24 s teaser in `../teaser/`, which the owner rejected as too slow and not kinetic.
**Formats:** 16:9 1920×1080, 9:16 1080×1920, 1:1 1080×1080. 30 fps, motion blur on fast moves. Burned-in type, plus SRT/VTT for the text and sound cues.
**Sound:** original beat-locked score + designed SFX, no voice (owner's choice). Code-built (`score.py`).

## Three-question test (sound off)
| Question | Answer the film must give |
|---|---|
| What is it? | **Player**, a fast, keyboard-first video player for Windows, macOS and Linux, with Xen watch parties built in |
| What does it do for me? | Picks up where you left off and finds the next episode. Makes video smoother and sharper on your own GPU. Fixes subtitles that are late or drift. Lets friends watch in sync from your own computer, no cloud |
| How do I get it? | It's a design concept: the end card says "Design concept · Windows · macOS · Linux". No URL, store badge, price or user count is invented |

**Product truth:** 21.5 s of 35 s (61%) shows the real prototype UI, captured from `../../index.html` by `capture.py`. No feature appears that the prototype doesn't show.

## Film bible
```
NAME:              Party Lines (with a Frame Rate hook)
LOGLINE:           Four friends are four coloured lines; wherever they run, the picture stays in step, and at the end they draw the name.
WORLD & MATERIAL:  Night water ink (#0B1A1D), light lines with weight, real UI panels floating in depth like screens in a dark room
SIGNATURE DEVICE:  The four person-lines (pool, coral, lilac, sand): they shoot out of the "60", race through every scene, end at real
                   UI (seek bar, avatars, sync markers) and finally draw the custom wordmark. Secondary: onion-skin ghost frames
                   (frame interpolation made visible) on the hook and on fast type
TYPE:              Custom lettering "Player" (lettering.js: stroke-built, play-triangle counter in P, playhead dot on a, the y's tail
                   becomes a seek track). Mozilla Headline variable (wdth 75→100, wght) as the kinetic statement face; words stretch
                   on the beat. Spline Sans Mono for counters. Satoshi only inside the real UI
MOTION LANGUAGE:   Morph & match + physical. Springs (f 2.4, ζ .42), gravity drops with bounce for markers and avatars, stutter
                   (12 fps steps) only in the 24, buttery otherwise. Fast moves get motion blur
TRANSITIONS:       Line wipe: the four lines sweep across and the next scene is revealed behind them. Exception (climax): a 0.5 s
                   silence and black, then the lines converge into the wordmark
CAMERA:            Travelling 2.5D: UI panels in perspective, push-ins on the detail that matters, one continuous drift for the film
COLOUR SCRIPT:     Act 1 graphite and white (24) → pool (60). Act 2 night ink. Act 3 each feature tinted by its line (picture pool,
                   subtitles lilac and coral dusk, Xen all four). Act 4 night ink, four colours resolve into white type
SOUND WORLD:       120 bpm synth pulse. Ticks on the stutter, a sub hit on the 60, a glass ping per person joining, liquid drops on
                   sync markers, keys on the montage, a riser into the name, silence before the end, a 3-note sonic logo
STRUCTURE:         0–4 hook (24 → 60) · 4–9 name + promise · 9–13 resume · 13–17 picture · 17–21 subtitles · 21–27 Xen ·
                   27–30.5 montage on beats · 30.5–35 end card (held 3.5 s)
THE MOMENT:        The four lines landing on the four avatars as the party badge reads "4 watching · In sync"
NEVER:             Logo spin, play-button morph, film strip, clapperboard, popcorn or cinema seats (category clichés); whoosh on
                   every cut; flashes faster than 3 per second; invented URLs, prices or user counts
```

## Originality guard
- **Not DENT's devices:** none used. No dot transitions, letterpress, template wall, split-flap, numbered chapters, or "made with" ending.
- **Category clichés named and avoided:** play-button morph, film strip, clapperboard.
- **Not the previous film** (teaser, `../teaser/`). It differs on five axes:
  - world: lines and UI in depth, not a landscape;
  - signature: person-lines and onion-skin, not ripples;
  - type: custom lettering plus variable stretch, not static headline;
  - motion: physical and morph at 120 bpm, not drift at 100;
  - structure: a 35 s reveal with real UI, not a 24 s atmosphere teaser.
- **Inside the brand:** Nightswim palette, person colours, Mozilla Headline, the app's own UI.

## Escalation moves
1. **Match cut:** the "60" digit strokes become the four lines.
2. **Silence before the payoff:** 0.5 s of black at 30.5 s, then the wordmark draws.
3. **Callback:** the end card's lines are the same four that left the "60".

## Licences
- Fonts: Mozilla Headline and Spline Sans Mono (OFL); Satoshi (ITF FFL), only inside the UI captures.
- Lettering, UI and sound: original, owner's.
- Kit scripts: DENT, Apache-2.0.

## QA results (final render, 2026-11-23)
| Check | 16:9 | 9:16 | 1:1 |
|---|---|---|---|
| Layout check every 0.5 s (small, overlap, clipped, cut, unsafe, rail) | clean | clean | clean |
| Energy (mean picture change, trailer floor 15, DENT launch film 35) | 25.3 | 27.6 | 25.6 |
| Loudness / true peak | −14.3 LUFS / −2.3 dBTP | same | same |
| A/V sync against score.wav | +0 ms | +0 ms | +0 ms |
| Frozen time, variety, black frames, captions | pass | pass | pass |

Earlier failures, and what fixed them:
- **Energy 8–10:** fixed with full-frame band wipes on every cut, a beat-locked camera pulse and a drifting colour light.
- **Black frame at the silence beat:** it is now ink plus one line.
- **Portrait unsafe zones:** labels moved up.

Not verified: no person has listened to the score yet.

## Deliverables (`design/claude-goat/video/`)
- `player-launch-16x9.mp4`, `player-launch-9x16.mp4`, `player-launch-1x1.mp4`
- `player-launch.srt`, `player-launch.vtt`
- `player-launch-thumbnail.jpg`

The earlier 24 s teaser (`player-teaser-*`) is superseded. It stays in the folder for comparison.
