# Xen

A desktop video player for Windows, macOS and Linux. The React interface runs inside a native Tauri window. A local Rust service opens files, resolves media links and hosts encrypted watch parties.

[Download Xen](https://github.com/jeelnadaa/xen/releases/latest) · [Build and test](BUILD.md) · [Product specification](SPEC.md)

| Platform | Install |
| --- | --- |
| Windows x64 | Run the setup EXE. The ZIP also runs after extraction. Keep its resources directory beside Xen.exe. |
| Apple Silicon | Open the arm64 DMG and drag Xen to Applications. |
| Intel Mac | Open the x64 DMG and drag Xen to Applications. |
| Linux x64 | Install the DEB or RPM with your package manager, or mark the AppImage executable and run it. |

Xen signs update packages with its own key. The installers lack commercial Windows publisher signing and Apple notarization. Check the release checksums and use your platform’s normal trust controls.

## Watch

Open a file or folder, drag media into the window, or paste a link. Direct HTTP(S), HLS and public sites supported by the bundled yt-dlp resolver are available. Site support depends on the site's formats, authentication requirements and extractor support. DRM services are outside the player’s scope.

Native playback uses the system WebView and its media codecs. On a local decode failure, Xen prepares a temporary H.264/AAC copy with FFmpeg, trying hardware acceleration first. Allow time and free space for this conversion. Closing Xen normally clears its session cache.

| Key | Action |
| --- | --- |
| Space, Enter, Esc | Play or pause, native fullscreen, close or go back |
| E, V, F | Live frame blending and upscaling, compare original, performance information |
| C, Y | Captions and timing |
| Shift+H, Shift+J, Shift+K | Mark audio, mark subtitle, apply sync |
| G, H | Show captions earlier or later |
| Ctrl+J, Ctrl+L | Watch party, playlist |

Use Settings → Controls to reassign shortcuts. Place an SRT or WebVTT file with the video’s base name beside the video, or load a caption file or embedded text track through Subtitles. Use Media tools → Convert & save to export a new file.

## Watch together

1. Open a video. In Watch party, choose a nickname, a party name and a mode. The host manages the session queue.
2. Choose **Sync only** when everyone has the same file. Guests can select matching local copies. **Host streams** lets participants request the currently playing local file, including arbitrary byte ranges. Guests can retain received media. Share only files you are allowed to distribute.
3. Copy the invitation privately. Guests paste it in Watch party → Join. The full invite contains the host address, access token and TLS certificate. Anyone with the invite and network access can join until the party ends.
4. Use **People** to restrict playback controls and **Queue** to add, remove or reorder media. Leaving as host stops the session.

Hosting opens a temporary TCP listener. Participants need a route to the host, normally a LAN or private VPN. Allow Xen on the trusted network if your firewall asks. If the wrong network interface is selected, replace the address before the port in the invite with the reachable IPv4 address. There is no relay or automatic NAT traversal. Host streaming serves original local media, so the guest needs a compatible decoder. The party does not forward web links or personal captions.

## Updates and data

Xen checks GitHub Releases daily by default. Change this or check manually in Settings → General. Install offered updates from the library when ready. Windows setup, macOS and AppImage installations support the updater. DEB and RPM users update through the package manager. An update from an extracted Windows ZIP launches the installer.

History and preferences are per-user WebView storage. History can contain full paths, media thumbnails and complete URLs. Incognito suppresses new playback history. The standalone [Xen.html](Xen.html) is a browser preview with sample artwork and simulated parties. Use the desktop installer for native features.

[The specification](SPEC.md) covers more than the current release. Frame generation uses adjacent-frame blending. Large conversion jobs require temporary disk space. Optical flow, AI models, HDR controls, casting, disc and tuner support, broadcast, and several other specialist presets remain future work.
