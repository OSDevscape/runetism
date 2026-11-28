"""Headless-Chrome tour of the 0.22 big map: teleports to each region, checks the zone name, takes screenshots. FRESH save dir: python3 regions_ui_test.py http://localhost:PORT outdir"""
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
R = json.load(open(__file__.replace('08-Quality_Assurance/regions_ui_test.py', '06-Game_Data/regions.json')))['regions']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=30000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(900))
    cmd('god')
    for r in R:
        x, y = r['cell'][0] * 64 + 32, r['cell'][1] * 64 + 32
        cmd(f'tele Bender {x} {y}'); pg.wait_for_timeout(4500)
        z = pg.evaluate('window.__osd.zone')
        print(r['id'], z)
        assert z == r['name'], (z, r['name'])
        pg.screenshot(path=f"{out}/reg_{r['id']}.png")
    assert not errs, errs[:5]; print('regions ui ok'); b.close()
