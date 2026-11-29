/* Live GitHub Releases download card.
   Fills each asset link from the latest public release and highlights the visitor's OS.
   Without network (or before the first release) every link falls back to the Releases page. */
const OS_MATCHERS = [
  ['windows', /win/i],
  ['macos', /mac|iphone|ipad/i],
  ['linux', /linux|x11|cros/i],
];

function detectOS() {
  const hint = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  for (const [os, re] of OS_MATCHERS) if (re.test(hint)) return os;
  return null;
}

function formatSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

export async function initReleases() {
  const card = document.getElementById('release-card');
  if (!card) return;
  const repo = card.dataset.repo;
  const meta = document.getElementById('release-meta');
  const title = document.getElementById('release-title');
  const note = document.getElementById('release-note');
  const primary = document.getElementById('release-primary');
  const sums = document.getElementById('release-sums');
  const os = detectOS();
  const links = [...card.querySelectorAll('a[data-asset]')];

  if (os) card.querySelector(`.release-group[data-os="${os}"]`)?.classList.add('is-yours');

  let release = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.ok) release = await res.json();
    else if (res.status === 404) meta.textContent = 'No release published yet';
    else meta.textContent = `GitHub answered ${res.status}. Links open the Releases page`;
  } catch {
    meta.textContent = 'Offline. Links open the Releases page';
  }
  card.removeAttribute('aria-busy');
  if (!release) {
    title.textContent = 'Releases appear here automatically';
    note.textContent = 'Each meaningful push to main builds Windows, macOS and Linux packages and publishes them on GitHub.';
    return;
  }

  const assets = release.assets || [];
  const date = new Date(release.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  meta.textContent = `${release.tag_name} · ${date}${release.prerelease ? ' · pre-release' : ''}`;
  title.textContent = release.name || `Xen ${release.tag_name}`;

  for (const a of links) {
    const asset = assets.find((x) => x.name.endsWith(a.dataset.asset));
    if (asset) {
      a.href = asset.browser_download_url;
      const size = formatSize(asset.size);
      if (size) a.insertAdjacentHTML('beforeend', ` <span class="mono asset-size">${size}</span>`);
    } else {
      a.href = release.html_url;
      a.setAttribute('aria-disabled', 'true');
      a.insertAdjacentText('beforeend', ' (not in this release)');
    }
  }
  const sumAsset = assets.find((x) => x.name === 'SHA256SUMS.txt');
  if (sumAsset) sums.href = sumAsset.browser_download_url;

  const preferred = { windows: 'windows-x64-setup.exe', macos: 'macos-arm64.dmg', linux: 'linux-x86_64.AppImage' }[os];
  const best = preferred && assets.find((x) => x.name.endsWith(preferred));
  if (best) {
    primary.href = best.browser_download_url;
    primary.textContent = `Download for ${{ windows: 'Windows', macos: 'macOS', linux: 'Linux' }[os]}`;
  } else {
    primary.href = release.html_url;
    primary.textContent = 'See release notes';
  }
}
