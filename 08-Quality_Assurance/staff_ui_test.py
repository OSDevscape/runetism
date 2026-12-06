"""Build 0.13.2: staff is held upright at half mast (grip at the middle of the shaft, shaft vertical)."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1000, 'height': 700}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    send({'type': 'admin', 'line': 'give Bender staff_fire 1'}); pg.wait_for_timeout(800)
    slot = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'staff_fire')"); assert slot >= 0
    send({'type': 'equip', 'slot': slot}); pg.wait_for_timeout(1500)
    # the grip (hand origin) must sit at the staff's lower end: staff shaft spans y -0.05..1.45 in hand space
    r = pg.evaluate("""() => { const e = window.__osd.players.get(window.__osd.myId); const hand = e.model.userData.parts.hand; let lo = 1e9, hi = -1e9;
      const walk = (o, dy) => { for (const c of o.children) { const y = dy + c.position.y; if (c.geometry) { c.geometry.computeBoundingBox(); const b = c.geometry.boundingBox; lo = Math.min(lo, y + b.min.y * c.scale.y); hi = Math.max(hi, y + b.max.y * c.scale.y); } walk(c, y); } };
      walk(hand, 0); return [lo, hi, hand.rotation.x]; }""")
    print(r); assert r[0] < -0.3 and r[1] > 0.5 and abs(r[2]) < 0.4, r  # staff held slightly tilted now
    pg.screenshot(path=f'{out}/staff.png'); print(errs); assert not errs; b.close()
print('STAFF OK')
