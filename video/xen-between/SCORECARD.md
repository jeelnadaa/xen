# SCORECARD: Xen launch film, "The Zoetrope" (draft v1)

Request: launch video for Xen. Insanely creative: custom typography, motion graphics, fluid motion, animation, 3D. Reveal 35–45 s, score + SFX with no voice, 16:9, "you decide".

| Criterion | Score | Evidence |
|---|---|---|
| Requirements coverage | 9 | 40 s reveal · 16:9 1080p60 · original score + SFX, no voice · custom XEN lettering · kinetic variable-width type · Three.js 3D (filmstrip → zoetrope, party space) · fluid 60 fps after an intentionally stepped Act 1 |
| Concept / distinctiveness | 9 | Product idea (frames in between) becomes the film's own frame rate. No category clichés (see VIDEO.md §3) |
| Typography | 8 | Lettering derived from the app mark. Width-interpolating headlines. Brand fonts (OFL) |
| Motion | 8 | One continuous 3D shot for 0–11.5 s, springs, blur windows, one transition family plus a climax match cut |
| Product truth / honesty | 9 | Spec text and arithmetic only. UI labelled as a reenactment. No invented numbers or URLs |
| Sound | 6 (capped) | −14.4 LUFS, −1.9 dBTP, A/V sync 0 ms. **Not yet heard by a person** |
| Technical QA | 7 | `video_qa.py`: 18 checks pass. **2 fail:** energy 6.4/255 per s (trailer floor 15) and the sync scene stays visually similar for 6.2 s (limit 6.0) |
| **Overall** | **8.0** | Meets the Standard target. The All-out target (≥ 9) is **not** met. Independent evaluators were not run |

## Top 3 improvements
1. **Energy:** add 2–3 hard cuts or insert shots (macro shots of a frame being generated, a full-bleed orb close-up), and brighten the mid-film proofs. This is a dark, smooth film, so a trailer-energy floor needs real cuts.
2. **Sync scene variety (17–23 s):** add a camera push into the waveform at the Sync moment, plus a full-screen flash of the snapped pills.
3. **Listen pass:** have a person check the mix (projector clicks at 0–2 s, pane pings, logo).
