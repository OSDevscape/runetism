"""0.25 Rune Realm tour: portal beside Zephyr -> hub -> every altar room (zone names, screenshots, no console errors). FRESH save dir: python3 realm_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=30000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(900))
    zone = lambda: pg.evaluate('window.__osd.zone')
    info = pg.evaluate('window.__osd.info.realm'); alt = pg.evaluate('window.__osd.info.altars')
    cmd('god'); cmd('tele Bender 132 111'); pg.wait_for_timeout(1500); print('start', zone()); pg.screenshot(path=f'{out}/realm_0_town.png')
    send({'type': 'stairs', 'id': 'town_portal'}); pg.wait_for_timeout(3500); z = zone(); print('after portal', z); assert z == 'The Rune Hub', z; pg.screenshot(path=f'{out}/realm_1_hub.png')
    for a in alt:
        pr = pg.evaluate("id => window.__osd.info.props.find(p => p.id === id)", 'to_' + a['id']); cmd(f"tele Bender {pr['x']} {pr['y'] + 1}"); send({'type': 'stairs', 'id': 'to_' + a['id']}); pg.wait_for_timeout(3000); z = zone(); want = a['name'].replace(' altar', '') + ' Room'; print(a['id'], z); assert z == want, (z, want)
        pg.screenshot(path=f"{out}/realm_room_{a['id']}.png")
        pr = pg.evaluate("id => window.__osd.info.props.find(p => p.id === id)", 'from_' + a['id']); cmd(f"tele Bender {pr['x']} {pr['y'] + 1}"); send({'type': 'stairs', 'id': 'from_' + a['id']}); pg.wait_for_timeout(3000); assert zone() == 'The Rune Hub', zone()
    assert not errs, errs[:5]; print('realm ui ok'); b.close()
