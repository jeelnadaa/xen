"""Capture real prototype screens (1920x1080, Nightswim dark) for the launch film.
Usage (from design/claude-goat/video/launch):  python capture.py
Writes ui/<name>.png. Every UI frame in the film comes from these captures: product truth."""
import pathlib
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve().parent
PROTO = (HERE.parent.parent / 'index.html').as_uri()
OUT = HERE / 'ui'; OUT.mkdir(exist_ok=True)
SHOTS = {
    'home': 'APP.TOUR[0][1][1][1]()',
    'player': 'APP.TOUR[1][1][0][1](); document.getElementById("app").dataset.idle="false"',
    'skip': 'APP.TOUR[1][1][3][1]()',
    'seekhover': 'APP.TOUR[1][1][5][1]()',
    'picture': 'APP.TOUR[2][1][0][1]()',
    'compare': 'APP.TOUR[2][1][1][1]()',
    'fps': 'APP.TOUR[2][1][3][1]()',
    'playlist': 'APP.TOUR[3][1][0][1]()',
    'subs': 'APP.TOUR[3][1][1][1]()',
    'sync': 'APP.TOUR[3][1][2][1]()',
    'party': 'APP.TOUR[4][1][9][1]()',
    'people': 'APP.TOUR[4][1][10][1]()',
    'reach': 'APP.TOUR[4][1][3][1]()',
    'invite': 'APP.TOUR[4][1][5][1]()',
    'wait': 'APP.TOUR[4][1][12][1]()',
    'palette': 'APP.TOUR[5][1][0][1](); document.getElementById("pal-input").value="sync"; document.getElementById("pal-input").dispatchEvent(new Event("input"))',
    'themes': 'APP.TOUR[5][1][2][1]()',
    'keys': 'APP.TOUR[5][1][3][1]()',
    'framegen': 'APP.TOUR[5][1][1][1]()',
}
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name, js in SHOTS.items():
        pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1, color_scheme='dark')
        pg.goto(PROTO); pg.evaluate('document.fonts.ready.then(()=>1)'); pg.wait_for_timeout(900)
        pg.evaluate(js); pg.wait_for_timeout(1600 if name in ('fps', 'wait', 'party') else 900)
        if name not in ('party', 'wait', 'skip'):
            pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.remove())")
        pg.evaluate("document.getElementById('app').dataset.idle='false'; document.getElementById('tip').classList.remove('show')")
        if name != 'seekhover': pg.evaluate("document.getElementById('seek').classList.remove('hovering')")
        pg.screenshot(path=str(OUT / f'{name}.png'))
        pg.close()
    b.close()
print('captured', len(SHOTS), 'screens into', OUT)
