# Xen · Desktop player design

Open [Xen.html](Xen.html) in Chrome or Edge. The file includes the interface, artwork, fonts and third-party licenses. It works offline with local media. No installation or server is required.

## Try the main flows

1. **Resume** opens the featured scene at the saved time. The nine sample titles use motion artwork and simulated timelines. Choose **Open file** to play a real video. Opening a folder builds a naturally sorted queue from the media you select.
2. **History** offers search, in-progress filtering, grid and list views, export, and removal. Use **Manage history** to clear it and see the empty Library, or restore the sample scenes. The eye button turns on incognito mode.
3. **Playlist** supports dragging, keyboard-accessible move controls, adding files, removal and JSON export. Each title’s menu also offers playlist actions.
4. **Subtitles** accepts an external SRT or WebVTT file. Press **Shift+H** when you hear the voice and **Shift+J** when the corresponding subtitle appears. Either order works. Press **Shift+K** to apply. In **Sync subtitles** you can select a specific cue before marking, add a second pair for drift, preview, undo, redo or export a corrected SRT. The signed delay field and G/H keys adjust the result independently.
5. **Watch party** previews hosting and joining. Start the preview during playback to open the chat dock. Try a reaction or send a time such as `12:40` and click it. Under **Queue**, hosts can add files or recent titles, move entries and remove them. Removing a playing title lets it finish. The session queue starts as a copy of the local playlist and disappears with the party.
6. **Settings** offers search across 14 categories. Try a different accent, OLED, reduced motion, larger captions or a different seek step.
7. **Settings → Controls** lets you search, record and clear shortcuts, resolve conflicts, restore defaults and transfer a keymap as JSON. In **Interface**, choose the control timeout. The default is three seconds. Fullscreen fades controls and hides the pointer even while paused. Dragging, keyboard navigation and open panels keep controls visible.
8. **Media tools** groups capture and desktop presets by task. Capture requires a source selection and browser permission. The remaining panels preview disc and tuner input, network discovery, conversion, broadcast, casting, track processing and interface extensions. Exporting a preset saves its configuration locally. [Section 23 of the specification](SPEC.md#235-desktop-feature-matrix) maps these to the desktop requirements.
9. **Enhance** opens live frame generation and upscaling in the player. The same switches in Settings persist between videos. Both default to off. Press V to compare the original without changing saved preferences.

## Live processing

Frame generation blends consecutive decoded frames. Adaptive mode uses the display cadence or a selected target. Fixed mode asks for 2× through 8× the source rate. Rendering is bounded by browser scheduling, display refresh and processing speed. Blending adds about one source frame of latency and can ghost at cuts. It leaves the media clock, audio speed and source file unchanged. Very long gaps and seeks discard the previous pair.

Upscaling supports bilinear, Catmull-Rom bicubic, adjustable sharpening and nearest-neighbor pixel art. Display fits the window at device resolution. Fixed 2×, 3× and 4× preserve the source proportions. Enlargement stops at 3840 × 2160 or its portrait equivalent. The window still fits the result using the chosen aspect ratio.

The panel reports input and canvas draw rates over the last sampling interval. Draws do not guarantee physical display presentation. Local video and animated samples use WebGL 2 where available. Direct HTTP media and environments without WebGL use Canvas 2D. This fallback substitutes browser high-quality scaling for the Bicubic and Sharp shaders. Browser picture-in-picture and frame export use the original video. The player composites captions after processing.

## Visual system

| Element | Treatment |
| --- | --- |
| Surfaces | Charcoal #111113, sidebar #171719, raised panels #1C1C20, fine translucent dividers |
| Foreground | Warm ivory #FAF7F2, secondary #A4A3AA, active orange #FF843F |
| Typography | Manrope for the wordmark, titles and headings. DM Sans for controls and body copy. Tabular numerals for clocks |
| Hierarchy | Persistent navigation at left, one featured resume action, four-column local history at desktop width |
| Motion | Slow camera movement, sunset particles and reflected light. Short press, hover and focus feedback. A morphing play control and brief center feedback |
| Playback | Stable full-viewport video with independent gradient overlays. The timeline captures the pointer until release, including drags outside its bounds |
| Adaptation | Sidebar collapses at 1050 px. Media cards respond to available content width. Secondary playback tools move to More. Compact windows use bottom navigation |
| Accessibility | Named navigation groups, keyboard focus rings, native dialogs, visible state changes, high contrast and solid overlay options. Reduced motion follows either the OS or the in-app setting |

Artwork sources and generation prompts are in [ART.md](ART.md).

## Default shortcuts

| Keys | Action |
| --- | --- |
| Ctrl K or Ctrl Shift P | Commands and recent titles |
| Ctrl O / Ctrl Shift O / Ctrl U | Open file, folder or URL |
| Ctrl H / Ctrl L / Ctrl J / Ctrl , | History, playlist, party or settings |
| Space / Enter / Esc | Play or pause, fullscreen, dismiss or go back |
| Left / Right, 0–9, T | Seek by step, jump to a percentage, go to time |
| Up / Down, M | Volume, mute |
| B | Mark loop start, end, then clear |
| C / I / F / L | Captions, file info, performance overlay, queue |
| E / V | Live enhancements, compare original |
| Y / Shift H / Shift J / Shift K | Open subtitle sync, mark audio, mark subtitle, apply |
| G / H, [ / ], Shift R | Captions earlier or later, previous or next cue, reset timing |
| A / J / K | Audio effects, sound earlier or later |
| Ctrl B / Shift B | Add or manage bookmarks |
| Ctrl Alt S / Shift C / Ctrl Shift M | Save frame, toggle clip recording, open Media tools |

The browser may reserve some shortcuts. All primary actions have onscreen equivalents.

## Runtime boundaries

This interactive design uses React, TypeScript and the browser media element. The native player, installers, background workers and network protocols in SPEC.md are separate implementation work.

- Playback depends on browser codecs and direct media URLs. The preview has no libmpv, streaming-site resolver, optical flow, RIFE, AI upscaling, multi-track decoder or native file associations. Sample chapter names are illustrative.
- The party UI is a local simulation. No guest connections, live synchronization, streaming, voice or external messaging occur.
- Preferences, queue and history use browser storage when available. The history can include full stream URLs and thumbnails. Use incognito for private playback. After a reload the browser requires selecting a local file again. Matching uses name, size and last-modified time. Moving or renaming files may break the association.
- Audio delay uses a separate playback clock for local media. The browser may introduce drift. Clip, camera and display recording depend on browser capture support and permissions. Frame stepping approximates a 24 fps source.
- Desktop presets are design previews. Native conversion, casting, broadcast, device selection, plugin installation, advanced subtitle formats and system-wide shortcut handling remain desktop integration work.

## Development

Use Node.js and npm. Run `npm ci` to install locked dependencies and `npm run dev` to start Vite. Run `npm run build` to type-check and rebuild both `dist/index.html` and `Xen.html`.

Run `npm test` after building. Chrome and FFmpeg must be installed. The Playwright check opens the standalone file, captures responsive layouts in `test-output/`, creates a short test video, loads captions, checks scrubbing, fullscreen inactivity, resume, shortcut reassignment, subtitle drift correction and SRT export, and exercises settings, commands, reduced motion, local party queues and chat.

The live renderer test generates alternating black and white frames for automated pixel checks in headless Chrome. It checks for intermediate gray values, output dimensions, pause, seek, resize and bypass, then repeats the checks with WebGL disabled.
