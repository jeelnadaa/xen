import pathlib, subprocess
from playwright.sync_api import sync_playwright
H = pathlib.Path(__file__).resolve().parent
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    for d in ('d1', 'd2', 'd3'):
        pg.goto((H / 'directions.html').as_uri() + f'?d={d}'); pg.wait_for_function('window.READY===true'); pg.wait_for_timeout(500)
        pg.screenshot(path=str(H / f'styleframe-{d}.png'))
    b.close()
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', 'styleframe-d1.png', '-i', 'styleframe-d2.png', '-i', 'styleframe-d3.png', '-filter_complex', '[0][1][2]vstack=inputs=3,scale=960:-1', 'directions-sheet.jpg'], cwd=H)
print('ok')
