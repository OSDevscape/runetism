"""Build 0.11.2: a log appears on the ground while lighting, the player steps off, a fire appears on the log tile. Needs logs in the starter pack or admin 'bender'."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    send({'type': 'admin', 'line': 'give Bender logs 2'}); pg.wait_for_timeout(500)
    pos = pg.evaluate("(() => { const e = window.__osd.players.get(window.__osd.myId); return [Math.round(e.mesh.position.x), Math.round(e.mesh.position.z)] })()")
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "tinderbox")')}); pg.wait_for_timeout(500)  # tools only work while equipped
    send({'type': 'light', 'slot': pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'logs')")})
    pg.wait_for_function("!!window.__osd.players.get(window.__osd.myId).logMesh", polling=30, timeout=10000)  # the log is down while lighting
    pg.screenshot(path=f'{out}/f1_log.png')
    pg.wait_for_function("window.__osd.fires.size === 1", timeout=8000); pg.wait_for_timeout(1500)
    end = pg.evaluate("(() => { const e = window.__osd.players.get(window.__osd.myId); return [Math.round(e.mesh.position.x), Math.round(e.mesh.position.z)] })()"); print(pos, end)
    assert end != pos and abs(end[0] - pos[0]) + abs(end[1] - pos[1]) <= 2
    assert not pg.evaluate("!!window.__osd.players.get(window.__osd.myId).logMesh"); pg.screenshot(path=f'{out}/f2_fire.png'); print(errs); assert not errs; b.close()
print('LIGHT UI OK')
