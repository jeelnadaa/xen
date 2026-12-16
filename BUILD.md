# Build and release Xen

## Optional enhancement models

Run `node scripts/train-models.mjs` to reproduce the four small lookup tables and the matching SHA-256 manifest. Check in new files under `website/public/models` alongside `src/model-hashes.ts`. Keep older tables available for clients using earlier manifests. The desktop app downloads its pinned files from the public main branch of this repository. The hosted demo uses same-origin assets. The browser tests serve the exact local tables in place of the remote URL and inject a damaged response to test rejection.

See [website deployment](website/README.md) for the Cloudflare configuration.

Use a native runner or machine for each target. The repository includes npm and Cargo lockfiles. CI uses Node 22, Python 3.12, curl and stable Rust. See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for the system toolchain.

## System packages

- Windows x64 needs the MSVC Rust toolchain, Visual Studio Build Tools with Desktop development with C++, a Windows SDK and WebView2. Use PowerShell and substitute `npm.cmd` if script execution is restricted.
- macOS needs the Xcode command-line tools and an SDK for your architecture. CI builds both Mac architectures from the Intel runner pool. It checks the app and bundled tool architectures with lipo.
- Ubuntu 22.04 needs `build-essential libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf xdg-utils libfuse2 rpm ffmpeg gstreamer1.0-libav gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-plugins-ugly`. See [Tauri’s AppImage notes](https://v2.tauri.app/distribute/appimage/) for compatibility limits.
- Fedora equivalents include `gcc gcc-c++ make webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel librsvg2-devel patchelf rpm-build`. On Arch, start with `base-devel webkit2gtk-4.1 libappindicator-gtk3 librsvg patchelf`. Install GStreamer plugins for the formats you need. The Debian-based runner builds the distributed Linux packages.

## Build

Run at the repository root. The tool preparation script downloads the native media executables and checks them against pinned SHA-256 digests before use. Their separate licenses and distribution information are in [NOTICE.txt](src-tauri/resources/NOTICE.txt).

```sh
npm ci
python scripts/tools.py
python scripts/neural.py
npm run desktop
```

The native worker needs CMake 3.20 or newer and a C++17 compiler. On Windows install the Visual Studio C++ workload with the x64 redistributables. Run `python scripts/neural.py` before desktop builds and Rust tests. It downloads pinned ncnn SDKs and builds the Tauri sidecar for the selected target. See [neural inference](neural/README.md) for model provenance.

Use `python3` if that is your Python 3 executable. Build the portable Windows layout and Linux and Mac assets with the [release workflow](.github/workflows/release.yml). Local bundles go in `src-tauri/target/release/bundle`. To specify a single format, append `-- --bundles nsis`, `-- --bundles app,dmg` or `-- --bundles deb,rpm,appimage` to the desktop command.

For development, use `npm run tauri -- dev`. For a local executable with the compiled interface and no installer, run `npm run desktop -- --debug --no-bundle --ci`. Browser-only `npm run build` generates the standalone Xen.html demo and requires no signing key.

## Tests

```sh
python scripts/test_neural.py
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run build
npm test
```

Add `--gpu` to the Python test on Vulkan hardware to compare both devices. The test runs both networks on generated pixels, checks midpoint motion and the 2× result, and compares GPU and CPU output. Chrome and an FFmpeg command on PATH are required for the playback suite. Rust tests exercise local range handling and two clients over pinned TLS, including restricted controls and sync-only access checks. Browser tests generate media and check interaction, captions, frames and scaling in WebGL and Canvas.

On Windows, after the above commands, build the debug executable and run `node scripts/windows-test.mjs`. This launches disposable WebView2 profiles for the test app, opens native windows, switches fullscreen, serves test media on loopback and tests watching together. The updater result is reported separately. Pass a path to an extracted Xen.exe to test the packaged build.

## Release

A non-documentation push to main or a manual dispatch on main starts one serialized release. The version job increments the latest published vMAJOR.MINOR.PATCH tag and writes that version into the Tauri build configuration on each runner. No version-bump commit is needed. A first release in a fork needs an existing stable tag and release, the correct repo URLs and a new signing key.

The publisher runs after all packages and tests pass. Its signing step uses the encrypted GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY`. Keep a protected offline backup. Only the public verification key belongs in the repository. Restrict write access to trusted maintainers because changes to the release workflow can affect signing. See the [Tauri updater documentation](https://v2.tauri.app/plugin/updater/) for key and manifest formats.

The publish job verifies the update binaries, version signatures and platform mappings, then uploads the installers, signatures, SHA256SUMS and latest.json to a draft before marking it latest. To verify downloaded updater assets from the repository root, place the four updater packages and latest.json in one directory and run `node scripts/verify.mjs path-to-directory`. The installer checksum list covers all packages. A failed upload leaves a draft for inspection. Never publish a partial update manifest.

The updater signing key is independent of Windows Authenticode and Apple Developer ID. macOS builds use ad hoc signing. The workflow does not notarize apps or sign Windows installers with a trusted commercial certificate.
