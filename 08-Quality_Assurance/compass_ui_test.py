"""Compass: click snaps North; right-click menu snaps N/E/S/W. Run against a FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); const g = document.getElementById('guideModal'); if (g) g.style.display = 'none'; }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(900))
    pg.wait_for_timeout(1500); cmd('give Bender quiver_1'); cmd('give Bender bronze_arrow 25')
    print('inv', pg.evaluate('window.__osd.me.inv.filter(Boolean).map(s=>s.id+":"+s.qty)'))
    pg.wait_for_timeout(1500)
    y = lambda: pg.evaluate('window.__osd.cam ? window.__osd.cam.yaw : null')
    print('yaw0', y())
    pg.evaluate('window.__osd.cam.yaw = 1.0'); pg.click('#compass'); pg.wait_for_timeout(100); assert abs(y()) < 1e-6, y()
    for label, want in [('East', -1.5708), ('South', 3.1416), ('West', 1.5708), ('North', 0)]:
        pg.evaluate('window.__osd.cam.yaw = 0.2' if label != 'North' else 'window.__osd.cam.yaw = 2.0')
        pg.click('#compass', button='right'); pg.wait_for_timeout(200)
        pg.click(f'#ctx .opt:has-text("Face {label}")'); pg.wait_for_timeout(100)
        d = (y() - want + 3.14159265) % 6.28318531 - 3.14159265; assert abs(d) < 0.01, (label, y())
    pg.wait_for_timeout(600); print(pg.evaluate("document.getElementById('compassSvg').style.transform"))
    pg.screenshot(path=f'{out}/compass.png'); print('page errors:', errs); assert not errs; b.close()
