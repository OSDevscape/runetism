"""Guild houses: tall front with the sign above the door, inside floors themed + only the current floor drawn. FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(500))
    G = pg.evaluate('window.__osd.info.guilds')
    for bi, gb in enumerate(G):
        d = gb['door']; ox = d['x'] + (1 if d['face'] == 'e' else -1)
        cmd(f'tele Bender {ox} {d["y"]}'); pg.wait_for_timeout(900); pg.screenshot(path=f'{out}/gl_out{bi}.png')
        for fl, f in gb['floors'].items():
            cmd(f'tele Bender {f["ox"]+8} {f["oy"]+8}'); pg.wait_for_timeout(1100); pg.screenshot(path=f'{out}/gl_in{bi}_{fl}.png')
    print('page errors:', errs); b.close()
