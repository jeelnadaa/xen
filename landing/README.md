# Xen landing page

Static site, no build step. Deployed on Cloudflare Pages at **https://xen.solarquack.in**.

## Cloudflare Pages setup (once)
1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick `jeelnadaa/xen`.
2. Build settings: Framework preset **None**, build command **empty**, build output directory **`landing`**.
3. After the first deploy: the project → Custom domains → **Set up a custom domain** → `xen.solarquack.in`. Because `solarquack.in` is on Cloudflare, the CNAME record is created for you.

Every push to `main` redeploys. `_headers` sets security headers and asset caching.

## Local preview
```
cd landing
python -m http.server 8765
```
Open http://localhost:8765. ES modules don't load from `file://`.

## Downloads
`js/releases.js` reads the latest GitHub release and links each build by file-name suffix (`windows-x64-setup.exe`, `macos-arm64.dmg`, `linux-x86_64.AppImage`, ...). Keep those suffixes in sync with `.github/workflows/release.yml`.

Cloudflare Pages limits each file to 25 MiB. Keep videos under that.
