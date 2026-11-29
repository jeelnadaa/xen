# VIDEO.md: Xen launch film, "The Zoetrope"

> Status: Draft (pending approval) · Kind: launch reveal · 40 s · 16:9 · 60 fps · score + SFX, no voice
> Brand source: `../../landing/DESIGN.md` (Signal Matrix). Product source: `../../SPEC.md`.

## 1. Brief
- **One message:** film is 24 still pictures a second, and Xen plays the frames in between.
- **What is it?** A GPU-first, mpv-class desktop video player with built-in P2P watch parties.
- **What does it do for me?** Smooth motion (frame generation T0–T3), subtitles that fit (two-point sync), sharper picture (real-time upscaling), and watching in sync with friends (no server, no account).
- **How do I get it?** Windows · Linux · macOS (end card). No URL exists yet, so none is shown or invented.
- **Audience:** film, anime and series enthusiasts; friends joining watch parties.
- **User choices:** Reveal 35–45 s · score + SFX, no voice · 16:9 only · "you decide everything" (so the bible below was **chosen by default**, not picked from three).
- **Note:** at the user's request the existing launch video in the project was not opened, so the "differ from the previous film" check was not run against it.

## 2. Film bible (chosen)
```
NAME:             The Zoetrope
LOGLINE:          A strip of 24 glass stills stutters through the dark until Xen pours the missing frames into the gaps,
                  and the strip curls into a spinning zoetrope.
WORLD & MATERIAL: thin glass frames (each a still of the same dusk scene, an orb mid-flight) floating in ocean-carbon space;
                  fog for depth, emerald rims on generated frames, white rims on original ones.
SIGNATURE DEVICE: the in-between: the film itself runs stepped at 12 fps (camera, type, grain, counters) until 8 s, then
                  everything turns continuous. Generated frames grow into gaps; the same idea returns as the subtitle snap,
                  the upscale divider and the five friends' frames sliding into one stack.
TYPE:             custom XEN lettering built from the app mark: X = white > + emerald < + gold diamond; E = three stacked
                  frames; N = two frames and the diagonal "motion" pouring between them. Headlines: Mozilla Headline 700
                  with every letter interpolating width 75 -> 100 as it rises (type doing frame-interpolation).
                  Datatype for counters/data, Mozilla Headline 300 condensed in emerald as the second voice.
MOTION LANGUAGE:  Mechanical precision (Act 1, stepped 12 fps) -> Liquid and organic (springs, eased flows, 60 fps, blur).
TRANSITIONS:      we fly through a glass frame (emerald-rimmed pane grows from the centre, covers, flies past the lens).
                  Exception at the climax: the party stack collapses straight into the wordmark (match cut, no pane).
CAMERA:           3D, one continuous shot 0–11.5 s (deck -> gap -> pull-back -> zoetrope); proofs are 2.5D UI planes
                  tilted in perspective over the blurred, still-spinning zoetrope; the party is its own 3D space.
COLOUR SCRIPT:    Act 1 near-monochrome carbon + white, gold only for "Nothing."; reveal floods emerald; proofs carbon with
                  emerald/gold data; party adds the five participant colours; end returns to carbon, emerald, gold.
SOUND WORLD:      Act 1 a dry projector (shutter clicks locked to the 12 new frames per second, motor hum, low drone);
                  0.6 s of silence; then glass: FM bell arps in flowing 16ths, warm pads, half-time pulse for the proofs,
                  full groove for the party. Sonic logo D-A-E (> ◆ <). 120 bpm, D minor.
STRUCTURE:        0 hook deck (counter 01->24) · 4 the gap ("And between them? Nothing.") · 7.4 silence · 8 the pour
                  (24 -> 60) · 9 name · 11.5 frame generation · 17 two-point sync · 23 upscaling · 28 watch party (peak)
                  · 35 end card.
THE MOMENT:       9.6–11 s: the strip has curled into a spinning ring of 60 glass frames with XEN locked in the middle.
NEVER:            play-button triangles, film reels or clapperboards, popcorn and couches, a tilted laptop, invented
                  numbers or users, DENT's own launch-film devices.
```

## 3. Originality guard
| Check | Result |
|---|---|
| DENT launch-film devices (orange dot, letterpress strike, template wall, split-flap, numbered chapters, "made with" ending) | None used. Labels are unnumbered. |
| Launch-reveal clichés (logo spin intro, dashboard tilt, stock people, "introducing…") | None. The name arrives at 9 s from the product's own idea. UI tilt is shallow and shows real spec content. |
| Video-player category clichés (play triangle, film reel/clapper, popcorn/couch) | None. The zoetrope is pre-cinema, so it turns the "film reel" cliché on its head on purpose. |
| Previous film in the project | Not checked: the user asked us not to look at the existing video. |
| Within brand | Brand palette, fonts and mark from `landing/DESIGN.md`. The lettering is derived from `xen-mark.svg`. |

## 4. Escalation moves
1. **Material transformation / reversal:** the film's own frame rate changes. It stutters at 12 fps until Xen arrives at 8.0 s.
2. **Silence before the payoff:** 7.4–8.0 s, with stillness and no music.
3. **The impossible continuous shot:** 0–11.5 s is one camera move from a single frame to the gap to the whole zoetrope.
4. **Callback:** the zoetrope ring and the lettering build return at 35 s.

## 5. Honesty (G6)
- Every UI value is either specification text (`24 fps → 60 fps (2.5x, FG on)`, tiers T0–T3, presets, the "Sam paused" / "Ria jumped to 12:40" toasts, the 40 ms / 1 s drift thresholds, the "within 100 ms" target, labelled as a target) or arithmetic: 60 % generated = 36/60; 16.7 ms = 1/60 s; a = 23.976/25 = 0.9590; b = −24 s / 1.0427 = −23.0 s.
- The product UI is a **reenactment** built from SPEC.md. The end card says so. The footage is procedural and original. The upscale split is illustrative.
- No user counts, ratings, benchmarks, URLs or prices. Participant nicknames are UI examples.

## 6. Build
- Engine: DENT video kit (`render.py`, `score.py`, `techniques.js`). Composition: `composition.html` (Three.js r160 on the film clock). Score: `score_xen.py`.
- Timing: `timeline.json` (120 bpm grid; panes at 11.5 / 17 / 23 / 28; blur windows on every fast move).
- Captions: `xen-zoetrope.srt` (description track for on-screen words; no voice).

## 10. Licences
| Asset | Source | Licence |
|---|---|---|
| Mozilla Headline, Mozilla Text, Datatype | Google Fonts | SIL OFL 1.1 |
| three.js r160 | jsdelivr / npm | MIT |
| DENT video kit (render/score/techniques) | DENT plugin | Apache-2.0 |
| Footage (dusk scene, orb), lettering, score and all SFX | made in code for this film | Project-owned |
| Xen mark (lettering source) | `landing/assets/xen-mark.svg` | Project asset |
