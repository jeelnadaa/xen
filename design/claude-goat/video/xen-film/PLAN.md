# PLAN.md — Xen launch film: "Through the Letters / Choir"

**Status:** Approved direction (1 + 3 combined). Plan only: nothing is built yet.
**Replaces:** `video/launch/` ("Party Lines"). Owner feedback on that film:
- it was not really kinetic, only bounces;
- the product name was wrong ("Player" instead of **Xen**);
- there was a nasty cut at the end (montage → silence frame);
- it needed real transition effects;
- shorter is fine if the experience is good.

**Mode:** Video · Launch reveal · All-out.
**Length:** **26 s** (13 bars at 120 bpm, beat 0.5 s), chosen by DENT; the owner said shorter is fine.
**Formats:** 16:9 1920×1080 (master), 9:16 1080×1920, 1:1 1080×1080. Each is its own composition, not a crop. 60 fps for the final render (the dives need it), 30 fps for drafts.
**Sound:** original score + designed SFX, no voice (code-built, `score.py`).
**Build with:** DENT video kit (`templates/video-kit/`), copied into `video/xen-film/`. Reuse `video/launch/capture.py` and `lettering.js` as starting points.

---

## 1. Three-question test (must pass sound-off)
| Question | Answer on screen |
|---|---|
| What is it? | **Xen**, a fast, keyboard-first video player with watch parties built in |
| What does it do for me? | Resumes where you left off. Smoother and sharper on your own GPU. Subtitles that fit. Friends watching in step, from your own computer |
| How do I get it? | End card: "Xen · Design concept · Windows · macOS · Linux" (no invented URL, price or store badge) |

**Product truth:** at least 60% of frames show real prototype UI, seen through the letters or full-frame (about 16 s of 26).

## 2. Film bible
```
NAME:              Through the Letters / Choir
LOGLINE:           The word XEN is a window. We dive through its letters into every feature, and every image arrives as four
                   out-of-step copies (four friends) that snap into one sharp frame.
WORLD & MATERIAL:  Night ink (#0B1A1D). Letters are apertures cut in darkness; behind them, the real app is lit like a screen in a dark room.
SIGNATURE DEVICE:  A. THE DIVE: the camera zooms through a letter's counter (the hole in E, the gap in N, the crossing of X) and the
                      next scene is what was inside it. This is the transition grammar.
                   B. THE LOCK: each new image or word enters as 4 colour copies (pool, coral, lilac, sand) offset in space and time
                      (+140 / −42 / +18 / 0 ms), then snaps into one white or real-colour image on a beat. This is the kinetic type.
TYPE:              Custom lettering "Xen" (new, §4). Mozilla Headline variable (wdth 75–100, wght 200–700) for statements, animated
                   per glyph: width breathes, weight hits on the beat, letters slide on their own baselines. Spline Sans Mono for
                   numbers (ms offsets, fps).
MOTION LANGUAGE:   Morph & match (dives, letter→UI matches) + Mechanical precision (the lock is exact, snaps on the beat). Fluid
                   between snaps: eased camera, no linear moves. One spring family (f 3.2, ζ .7: crisp, no wobble). No bouncy drops.
TRANSITIONS:       The dive through a counter (A) for every scene change. The exception, at the climax: all four copies of the whole
                   frame drift apart and lock into the end card.
CAMERA:            One continuous virtual camera through a 3D type set (CSS 3D or Three.js): letters at different Z depths, so we fly
                   through them. Never a hard cut until the end card lock.
COLOUR SCRIPT:     Act 1 ink + white letter outlines. Act 2 the UI glows through the letters (pool). Act 3 each feature tinted by the
                   friend whose copy locks last (coral, lilac, sand). Act 4 all four colours converge into white.
SOUND WORLD:       120 bpm. Granular "four voices" pad: four detuned copies of each chord that drift and lock into unison on the
                   downbeat (the audio version of the lock). Whoosh-free dives: a rising filtered noise with a pitch drop as we pass
                   through each counter, a sub "thump" on every lock, glass pings per friend, a 3-note sonic logo that resolves from
                   detuned to unison.
STRUCTURE:         0–3 hook · 3–7 name · 7–19 three dives (resume+picture · subtitles · Xen party) · 19–22 montage dive · 22–26 end lock
THE MOMENT:        The camera flying through the counter of the E and the party UI unfolding behind it, as four avatars lock into one
                   "In sync".
NEVER:             Bouncy drops, logo spin, play-button morph, film strip or clapperboard, whoosh on every cut, flashes faster than 3/s,
                   any hard cut except the final lock, the word "Player", invented URLs or prices.
```

## 3. Requirements (ID → acceptance → how to verify)
| ID | Requirement | Acceptance | Verify |
|---|---|---|---|
| F1 | Name is **Xen** everywhere | "Player" appears nowhere in the film, captions, VIDEO.md or thumbnail. Captures are retaken after the prototype rename (F12) | Search frames and captions; `grep -ri player` in xen-film/ |
| F2 | Real kinetic typography | Every statement animates per glyph with ≥ 2 properties (position, width axis, weight, copy offset). No word simply fades or bounces in. Type itself transforms (letters become windows, counters become doorways) | Stills every 0.25 s on 3 statements |
| F3 | Dive transition | Every scene change (except the climax) is a continuous zoom through a counter, with no frame where both scenes are blank. Scale 1 → about 40 over 0.6–0.8 s on an eased curve, motion blur on | Frame-by-frame at each dive (60 fps) |
| F4 | Lock (desync → sync) | Images and words enter as 4 offset colour copies (screen blend) and lock on a beat within 0.25 s. Offsets shown in mono ms for the Xen beat | Stills at lock start, mid and end |
| F5 | Fast, not too fast | No shot shorter than 1 beat (0.5 s) except the montage (min 0.5 s). Every statement readable: ≥ 0.5 s + 0.3 s/word fully locked | Timing table in VIDEO.md |
| F6 | **No nasty ending cut** | The last feature dives into the end card. A 0.4 s silence is allowed only as a held, locked frame, never a jump to an empty frame. The end card holds ≥ 3 s, fully still for the last 1.5 s | Watch 18–26 s at full speed and frame-step |
| F7 | Product truth | ≥ 60% of frames show readable real UI (inside letters or full-frame) | Count in VIDEO.md |
| F8 | Custom lettering | New "Xen" wordmark (§4) used for the hook, the windows and the end card | Style frame + final frame |
| F9 | Three layouts | 16:9, 9:16, 1:1 designed separately. Kit layout check clean (no small, overlap, clip, cut, unsafe, rail) | `render.py stills` per ratio |
| F10 | Sound | Score + SFX on the timing grid. −14 LUFS ±1, true peak ≤ −1 dBTP, A/V offset ≤ 20 ms. **A person listens** before delivery | `video_qa.py` + owner listen |
| F11 | QA | `video_qa.py --kind trailer` passes for all three ratios. Energy ≥ 25 (aim 30+). No unintended black frames | QA output pasted in VIDEO.md |
| F12 | Prototype says Xen | Before capturing: product-name strings in the prototype change from "Player" to "Xen" (title bar, `<title>`, home copy, brand page, OG image, DESIGN.md). Feature names stay | grep + screenshots |

## 4. Custom lettering "Xen" (build first; everything depends on it)
- **Grid:** cap height 160, x-height 110, stroke 26, square-ish round corners (radius 10, matching the app's squircle pills).
- **X:** two crossing strokes drawn as **two seek tracks** crossing (two timelines meeting = watching together). At the crossing, a playhead dot is shared by both tracks. **Its counter (the four triangular gaps) is dive door #1.**
- **e:** a closed lowercase e. Its **bowl is a near-circle large enough to dive through** (dive door #2). The crossbar is a short seek track with a playhead.
- **n:** a single arch. **The arch gap is dive door #3** (the party scene lives under it).
- **Deliverable:** `xen-lettering.js` exporting `svg()` plus, for each glyph, a `door` rect or path (the dive target in glyph coordinates) and `strokes` (pathLength = 1 for draw-on).
- **Also export** the same paths as `brand/xen-wordmark.svg` and update the app icon later (separate task).

## 5. Beat sheet (120 bpm · beat 0.5 s · 52 beats)
| Time | Beats | Picture | Type | Transition out | Sound |
|---|---|---|---|---|---|
| 0.0–1.0 | 1–2 | Frame 1 is the hook: four colour copies of a huge **X** (seek-track strokes), each drifting at its ms offset | — | — | Four detuned pad voices, no lock |
| 1.0–1.5 | 3 | The four X copies **lock** into one white X with a shared playhead | "in step" builds under it, letter by letter: width 75 → 100, weight 200 → 700 | — | Sub thump + unison chord |
| 1.5–3.0 | 4–6 | **e** and **n** draw on next to the X (stroke draw 0.35 s each, on beats). Wordmark "Xen" complete | — | Camera starts pushing toward the e's bowl | Two ticks, rising filter |
| 3.0–3.7 | 7–8 | **DIVE #1 through the e's bowl** (scale 1 → 40, blur). Inside: the real player UI | — | Dive | Filtered rise → pitch drop at pass-through |
| 3.7–7.0 | 8–14 | Player UI in 3D depth; the resume toast and seek bar **lock** from 4 copies. Statement: **"Picks up where you left off."** (per-word lock, offset ms visible for 0.2 s) | Kinetic | Push into the seek bar → it stretches into a giant horizontal letter "—" that becomes the frame edge | Lock thumps on beats 9, 11, 13 |
| 7.0–10.5 | 15–21 | Picture beat: FPS overlay locks; **"24" in 4 copies → "60" locks** (frame generation as the lock). A/B divider sweeps across the real capture. Statements **"Smoother." / "Sharper."** with weight hits | Kinetic, numbers in mono | **DIVE #2 through the counter of the "0" in "60"** | Rise → drop |
| 10.5–14.0 | 21–28 | Subtitles beat: the subtitle line appears **late and in 4 copies**; voice marks A and B snap; the copies slide into one aligned line exactly on beat 26 (a literal sync). Real sync panel at the side | **"Subtitles that fit."** | **DIVE #3 through the bowl of the subtitle "o"** (in "who"); keep the word "who" readable for 0.5 s first | Liquid drops on A and B, unison lock |
| 14.0–19.0 | 28–38 | **Xen party (the moment):** dive lands under the **n's arch**; the party UI unfolds. Four avatars arrive as **one avatar in 4 copies** that splits into four people, then lock: "+140 · −42 · +18 · 0 ms → In sync" (mono numbers lock to 0). Reactions rise in 4 copies that lock | **"Watch together. From your own computer."** | Camera pulls back out through the n's arch | Glass pings per person, lock chord |
| 19.0–22.0 | 38–44 | **Montage through letters:** 6 real screens (palette, themes, keys, playlist, invite, frame gen), each seen through a different glyph of "X E N X E N", **0.5 s each**, each locking from 4 copies | Mono label per screen | Each is a mini dive (scale 1 → 3, not a full dive) | Key ticks on beats |
| 22.0–22.5 | 45 | **Climax (the only exception):** the whole frame splits into 4 colour copies that drift apart (still moving, never empty) | — | Copies converge | Detuned swell, then 0.25 s near-silence |
| 22.5–26.0 | 46–52 | **End lock:** the copies lock into the **Xen wordmark** (white, shared playhead). Tagline **"Every frame, in step."** locks per word. Then "Design concept · Windows · macOS · Linux". **Fully still from 24.5 s** | Kinetic, then still | — (end) | Sonic logo: 3 notes detuned → unison, room tail |

**Fixing the nasty cut (F6):** the old film jumped from the montage straight into an empty silence frame. Now the montage's last letter-window grows into the climax split. The split never leaves an empty frame, and the silence (0.25 s) sits on a moving, converging image.

## 6. Technical approach
- **Engine:** DENT video kit `render.py` / `score.py`. The page contract is `render(t)` deterministic, `READY` and `?w&h`.
- **3D type set:**
  - CSS 3D: `#world` with `perspective: 1200px`, each glyph an SVG at its own `translateZ`.
  - Dive: animate the camera's `translateZ` and `scale` toward the door centre: `scale = exp(lerp(0, ln 40, ease(k)))`, so the zoom feels constant-speed.
  - Re-centre the transform origin on the door each frame.
  - If CSS 3D aliases at scale 40, fall back to Three.js with SVG → `ShapeGeometry` (kit `scene3d()`).
- **Windows into UI:** each glyph's SVG `clipPath` holds the real capture (`<image>`) for its scene. The capture behind a door is pre-positioned so the dive lands on the right UI region.
- **The lock:**
  - 4 copies, `mix-blend-mode: screen`, each tinted with an SVG `feColorMatrix` per person colour.
  - Position offsets `(dx, dy)` and a time offset (each copy samples `render` at `t − offset`).
  - Converge with the crisp spring.
  - Final white copy via colour matrix to identity.
  - Keep total screen-blend luminance ≤ the original's so it never flashes.
- **Kinetic type:** split into glyph spans. Each glyph gets `font-variation-settings: "wdth" w, "wght" g`, `translateY` on its own baseline, and a lock offset. Width "breathes" ±8 on off-beats; weight hits 700 on downbeats.
- **Motion blur:** kit `blur` windows on every dive and on the climax. Final render at 60 fps.
- **Fonts:** load and measure before `READY` (`DENTFX.loadFonts`), with every weight and width used.
- **Captures:** re-run `capture.py` after F12. Add captures for the scenes needed at 2× (`device_scale_factor=2`) so the UI stays sharp at the bottom of dives.

## 7. Layout per ratio
| Ratio | Wordmark | Statements | UI windows |
|---|---|---|---|
| 16:9 | Centre, 1200 wide | Left column, x 110, 92–120 px | Right two-thirds |
| 9:16 | Top third, 900 wide | Lower third, above the 20% bottom safe zone, ≤ 14 characters per line | Middle band, full width; dive doors centred |
| 1:1 | Centre, 820 wide | Below the UI, 64–80 px | Top half |

9:16 safe zones: keep text out of the top 12%, the bottom 20% and the right action rail.

## 8. Phases and estimates (do in order; stop and look after each)
1. **Rename to Xen (F12).** Change the strings in the prototype, re-run `capture.py` at 2×, update the brand page and OG image. *About 30 min.*
2. **Lettering.** Write `xen-lettering.js` with doors. Style frame: the X lock, the wordmark, the e-door. Owner approves. *About 45 min.*
3. **Engine + timeline.** Copy the kit, write `timeline.json` from §5 (events on the beat grid), `composition.html` with the world, camera, lock() and kinetic(). *About 1.5 h.*
4. **Scenes** in order: hook → name → dive 1 → resume → picture → dive 2 → subtitles → dive 3 → party → montage → climax → end. Stills every 0.5 s after each scene. *About 2.5 h.*
5. **Score.** Register a `fourvoices` style in `score_xen.py` (detuned copies that converge on downbeats) plus SFX families: dive rise and drop, lock thump, glass ping, sonic logo. *About 45 min.*
6. **Ratios.** Lay out 9:16 and 1:1 (§7); check stills in each. *About 1 h.*
7. **Draft → final.** Run `render.py video --draft`, watch, fix. Then the finals at 60 fps × 3 ratios (about 6–10 min each). *About 45 min.*
8. **QA + delivery.** `video_qa.py` per ratio, captions (SRT/VTT, ≤ 42 characters per line, cues ≥ 1 s), thumbnail, VIDEO.md, owner listens, then delete or archive `video/launch/` and `video/teaser/` outputs. *About 30 min.*

## 9. Risks
| Risk | Mitigation |
|---|---|
| CSS 3D zoom to 40× blurs or aliases | 2× captures; Three.js fallback; keep the last 20% of the dive as a cross-dissolve into the full-res capture |
| Screen-blended copies flash or blow out | Clamp luminance, cap offset copies at 0.7 opacity, and check flashes < 3/s |
| Too fast to read | F5 timing rule; read every statement aloud at film speed during the draft |
| 9:16 doors land off-centre | Per-ratio door targets in `timeline.json` |
| Render time at 60 fps | Draft at 30 fps; final once per ratio; render when the machine is idle (owner games) |

## 10. Definition of done
- Every F-row passes with evidence in VIDEO.md.
- `video_qa.py` passes ×3 with energy ≥ 25.
- Owner watched it (and listened) and approved.
- An independent re-score of the film is ≥ 9 with no line < 8.

## 11. Plan audit
| # | Finding | Class | Fix in plan |
|---|---|---|---|
| 1 | Prototype UI still says "Player" in places, so captures would contradict F1 | Blocker | Phase 1 renames first (F12) |
| 2 | Deep zooms need sharper captures | Major | 2× captures + the cross-dissolve at the end of each dive |
| 3 | "Insanely creative" could trade off readability | Major | F5 reading-time rule and a sound-off three-question test |
| 4 | The previous films' devices (person-lines, band wipes) could creep back | Minor | Originality guard: no lines or band wipes. The lock and the dive replace them |
| 5 | Sound has never been heard by a person | Major | F10 requires an owner listen before delivery |
