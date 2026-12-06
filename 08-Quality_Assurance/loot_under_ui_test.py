"""Loot under a monster: its right-click menu lists 'Take <item>' and the pickup really works. Run against a FRESH save dir."""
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
    pg.wait_for_timeout(1500)
    slot = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'knife')"); assert slot >= 0
    send({'type': 'drop', 'slot': slot}); pg.wait_for_function('window.__osd.ground.size > 0', timeout=8000)
    pos = pg.evaluate("(() => { const m = [...window.__osd.ground.values()][0]; return { x: m.position.x, z: m.position.z, name: m.userData.pick.name, id: m.userData.pick.id }; })()"); print(pos)
    # a monster standing on that tile (its pick data carries the world position of the monster)
    labels = pg.evaluate("(p) => window.__osd.ctxEntries({ kind: 'monster', id: 99, name: 'Cave rat', def: { level: 2 }, wx: p.x + 0.2, wz: p.z - 0.1 }, { x: 1, y: 1 }).map(e => e.label)", pos); print(labels)
    assert labels[0] == 'Attack Cave rat' and f"Take {pos['name']}" in labels and labels.index(f"Take {pos['name']}") < labels.index('Examine'), labels
    far = pg.evaluate("(p) => window.__osd.ctxEntries({ kind: 'monster', id: 99, name: 'Cave rat', def: { level: 2 }, wx: p.x + 3, wz: p.z }, null).map(e => e.label)", pos); assert not any(l.startswith('Take') for l in far), far
    tile = pg.evaluate("(p) => window.__osd.ctxEntries({ kind: 'tile', x: 1, y: 1 }, { x: 1, y: 1 }).map(e => e.label)", pos); assert tile == ['Examine'.replace('Examine', 'Walk here')], tile
    pg.evaluate("(p) => window.__osd.ctxEntries({ kind: 'monster', id: 99, name: 'Cave rat', def: { level: 2 }, wx: p.x, wz: p.z }, null).find(e => e.label.startsWith('Take')).fn()", pos)
    pg.wait_for_function("window.__osd.me.inv.some(s => s && s.id === 'knife') && window.__osd.me.inv.filter(s => s && s.id === 'knife').length >= 1 && window.__osd.ground.size === 0", timeout=10000)
    print('page errors:', errs); assert not errs; b.close(); print('LOOT UNDER OK')
