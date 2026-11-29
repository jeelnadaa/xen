# Player screening room

**Design status** · Draft for owner review. Open [the interactive preview](index.html) directly in a current desktop browser. [The default view](preview.png) captures the opening composition. No installation or build step is required.

## Art direction

The design borrows from an alpine screening room. Warm limestone in the frame supplies the amber used for the transport, current item and focus ring. The image receives the largest uninterrupted area. A serif episode title belongs to the film, while system sans-serif labels and monospaced timecodes belong to the player. The initial sample is paused so the viewer can inspect its composition. Playing removes the title and reveals timed captions.

The owner chose a quiet cinematic direction. DENT informed hierarchy, native controls, reduced-motion handling, visible states and review. The four-episode documentary, its title treatments and the desktop layout are design choices for this preview. All film titles, metadata, subtitle excerpts and performance readings in the sample are fixtures.

## Workspace and navigation

| Surface | Reach it | Intended task |
|---|---|---|
| Screening room | Player | Play, seek, change speed and volume, switch episodes and enter fullscreen |
| Queue and chapters | Right dock | Read episode order, duration and watched status, reorder by dragging, jump to a named chapter |
| Session controls | Below transport | Change audio preferences, select subtitles and adjust processing |
| History | Header | Find and resume a file, pause recording or clear saved positions |
| Start screen | Commands → Open start screen | Open a file or stream, or return to a recent position |
| Subtitle studio | Subtitle track | Select two tracks, style each, mark voice/subtitle pairs, preview corrections, edit lines and export |
| Xen party | Header | Set up or join a sample room, inspect connectivity, manage participants, share a queue and chat |
| Settings | Gear | Search across all fourteen settings groups and restore individual defaults |
| Commands | Ctrl K or Ctrl Shift P | Find actions or an episode by name, discover keyboard bindings |
| Diagnostics | I or F when the player has focus | Read file metadata or cycle the statistics overlay |
| Comparison | Commands → Compare processing | Drag the divider to compare a softened and sharp sample frame |

## Visual system

- Surface levels use the canvas `#101213`, panel `#191c1e`, separator `#333638`, primary text `#f1efeb` and secondary text `#adb1b3`. Amber `#f4b46e` identifies playback state. The current row also has a border and three-bar indicator.
- The large-screen grid gives the stage about 72% of the available workspace. At 840 px the queue moves beneath the transport. Below 590 px the primary navigation receives its own row and session controls stack.
- Native dialogs use a visible heading and close button. Escape dismisses them and returns focus to the invoking control. Party chat docks beside playback so it can stay open while viewing.
- The amber play button stays centered independently of volume and display controls. Session tiles share a label, value, icon and disclosure layout.
- Hover and focus have separate treatments. Reduced-motion preferences turn off panel entrances and sample-frame movement. The preview starts silently.
- The default theme is dark. Settings includes light, OLED, high contrast and system appearance.

## Native implementation handoff

| Spec area | Design behavior at the native boundary |
|---|---|
| Playback and streaming (§4, §10) | Browser-supported local files and direct media URLs play in the preview. The native engine supplies format detection, HDR, disc support, system PiP, audio-device routing and decoder fallback. On failure, preserve the timeline and report the recovery action. |
| Series and history (§5–6) | Default dock uses natural episode order. Keep the active row anchored during reordering. In the native player identify files by partial hash, restore moved files, show missing-episode gaps and carry language preferences between episodes. Browser resume uses file names. |
| Subtitles (§7) | Preserve the video reference in Sync. Let one marked pair preview offset and two pairs preview drift. Keep correction reversible. Search, transcription and encoding jobs show their intended workflows using sample results. |
| Image processing (§8–9) | Group presets and automatic fallback by module. Restrict GPU-only choices on the CPU preview device. Use the split comparison and performance overlay as the native renderer’s inspection surfaces. |
| Controls and profiles (§11) | Saved bindings for transport, fullscreen, commands, file information and chapter navigation act on the player. Keep specialist settings searchable. Native platform integration supplies gamepads, gestures, profile matching and localization. |
| Modules, hardware and privacy (§2–3, §12–18) | Surface package footprints, switch state, hardware requirements and fallback explanations. Module downloads, OS permissions, IPC, CLI, worker recovery and telemetry choices require native services. |
| Updates (§21) | Settings contains a sample release, staging, postponement and skip states. Native releases need download verification, rollback and package-manager routing. |
| Watch parties (§22) | Local room simulation demonstrates host and guest paths, approval, upload estimates, sync status and chat. The native transport must provide actual peer connectivity, encryption, clock alignment and streaming. |

## Assets and dependencies

| Asset | Source and use |
|---|---|
| Four alpine stills | Generated for this preview with ImageGen. The local JPEGs are independent crops from one contact sheet. |
| Brand mark and interface glyphs | Original vectors drawn for this project. |
| Type | System-provided Segoe UI, Georgia and Consolas with fallback families. No font files are redistributed. |
| Runtime | Local HTML, CSS and JavaScript. The example room and sample film require no network access. |

## Review

See [verification results](SCORECARD.md). This prototype establishes interaction and visual behavior. Native performance budgets, real-device accessibility, cross-platform rendering and production networking remain implementation acceptance work.
