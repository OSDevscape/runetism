"""Build 0.12.0: the 5-floor dungeon through the real client. Fresh save dir; admin 'Bender'."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    pos = lambda: pg.evaluate("(() => { const S = window.__osd, e = S.players.get(S.myId); return [Math.round(e.mesh.position.x), Math.round(e.mesh.position.z)] })()")
    assert pg.evaluate('window.__osd.info.N') == 128
    send({'type': 'admin', 'line': 'god Bender'}); send({'type': 'admin', 'line': 'tele Bender 48 52'}); pg.wait_for_timeout(1500); pg.screenshot(path=f'{out}/d1_gate.png')
    send({'type': 'stairs', 'id': 'down0'}); pg.wait_for_function("window.__osd.players.get(window.__osd.myId).view.x >= 68", timeout=15000); pg.wait_for_timeout(1500)
    print('floor1 at', pos(), pg.evaluate("window.__osd.zone")); pg.screenshot(path=f'{out}/d2_floor1.png')
    send({'type': 'admin', 'line': 'tele Bender 79 18'}); pg.wait_for_timeout(1200); pg.screenshot(path=f'{out}/d3_centre.png')
    send({'type': 'stairs', 'id': 'down1'}); pg.wait_for_function("window.__osd.players.get(window.__osd.myId).view.x >= 98", timeout=15000); pg.wait_for_timeout(1000); print('floor2 at', pos())
    mons = pg.evaluate("[...window.__osd.monsters.values()].filter(m => m.view.x >= 98 && m.view.y < 30).map(m => m.def.id)"); print('floor2 monsters', set(mons)); assert len(mons) >= 8
    pg.screenshot(path=f'{out}/d4_floor2.png')
    send({'type': 'stairs', 'id': 'rope2'}); pg.wait_for_function("window.__osd.players.get(window.__osd.myId).view.x < 64", timeout=15000); print('after rope', pos()); assert pos() == [48, 52]
    print(errs); assert not errs; b.close()
print('DUNGEON UI OK')
