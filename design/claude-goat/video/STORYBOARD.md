# Launch teaser: storyboard (draft, not rendered yet)

**Status:** Script and storyboard ready. Rendering is **on hold** at the owner's request (machine in use). Nothing has been rendered.
**Format:** 24 s · 16:9 1920×1080 at 30 fps, plus a 9:16 1080×1920 cut · no narration · original synthesised music bed (Web Audio/FFmpeg) · burned-in on-screen text only, no claims or numbers that aren't in the spec.
**Built with:** DENT video-kit (HTML composition → Playwright frame capture → FFmpeg), the prototype's own CSS tokens and code-built scenes.
**Film bible (Nightswim):** night water, slow light; type is Mozilla Headline condensed; motion is soft springs and drift; colour is pool and coral on night ink; sound is low pads, droplets and one soft chord.

| # | Time | Picture | On-screen text | Sound |
|---|---|---|---|---|
| 1 | 0.0–2.0 | Black. One droplet hits still water; a ring of caustic light spreads | — | Droplet, low pad fades in |
| 2 | 2.0–5.0 | The lake scene fades up; the floating control island rises into place | **Every frame,** | Pad, soft pulse |
| 3 | 5.0–7.5 | Seek bar scrubs; thumbnail preview follows; chapter name appears | **in step.** | Tick on the chapter mark |
| 4 | 7.5–10.5 | FPS overlay snaps in: 23.976 fps → 59.94 fps (FG on); split A/B divider sweeps across | Frame generation. Upscaling. On your GPU. | Rising filter sweep |
| 5 | 10.5–13.5 | Subtitle panel: two-point sync marks A and B, formula settles | Subtitles that fit. Even when they don't. | Two ticks, small resolve |
| 6 | 13.5–18.0 | Xen: four faces join (rings ripple), reactions bubble up over the video, “Waiting for Jun…” resolves | Watch together. From your own computer. | Join bells, bubble pops, sync chord |
| 7 | 18.0–21.0 | Pull back: home screen with continue-watching cards drifting on caustics | No accounts. No cloud. | Pad swells |
| 8 | 21.0–24.0 | App icon lands on the wave; wordmark | **Player** · Xen parties | Final soft chord, droplet tail |

**Accessibility:** no flashes faster than 3 per second; every line holds at least 0.5 s + 0.3 s per word; captions file (.vtt) for the text and sound cues; poster frame from shot 8.
**QA when rendered:** `scripts/video_qa.py` (colour range, frozen frames, loudness −16 LUFS ±1, true peak ≤ −1 dBTP), look at every 1 s contact sheet.
