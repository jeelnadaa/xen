Xen adds live RIFE 4.6 frame generation and Real-ESRGAN AnimeVideo-v3 2× upscaling. Download either model in Settings → Models, then open Enhance (E) during playback to switch models or combine them. Press V to compare with the original.

Inference runs locally on Vulkan first, with automatic CPU fallback and a CPU-only option. Enhance shows the active device, processing size and measured frame rates. Adaptive mode can reduce inference resolution or skip work to keep up with playback. Performance depends on your hardware and video.

Update checks now allow a minute for slower GitHub connections. Checking manually during startup shows the progress of the existing request. A failed background check retries on the next hourly check while Xen is open.

- Windows x64 users can install with the setup EXE. A ZIP is also available.
- On macOS, use the arm64 DMG for Apple Silicon or the x64 DMG for Intel. Drag Xen into Applications.
- Linux x64 users can install the DEB or RPM, or make the AppImage executable for in-app updates.

Update packages are signed by Xen. The Windows and macOS installers have no commercial OS signing certificate or Apple notarization. System security prompts may appear. Check SHA256SUMS before installation.

Parties require a reachable host on your LAN or private VPN. Keep invitations private. Public-site playback depends on site availability and format support.
