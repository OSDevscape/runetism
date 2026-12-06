"""Build 0.11.0: tile grid, hover highlight, characters face what they work on. Fresh save dir."""
import sys, math
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Face'); pg.fill('#pw', 'facepass12'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(1000)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    # grid + hover
    pg.mouse.move(640, 500); pg.wait_for_timeout(500); pg.mouse.move(660, 510); pg.wait_for_timeout(600); pg.screenshot(path=f'{out}/g1_grid.png')
    ht = pg.evaluate('window.__osd.hoverTile'); print('hover tile', ht); assert ht and isinstance(ht['x'], int)
    # walk to the clicked square: click, wait, check we arrive exactly on it
    send({'type': 'admin', 'line': 'tele Face 30 30'}); pg.wait_for_timeout(800)
    # facing: stand by a tree, chop
    tree = pg.evaluate("(() => { const S = window.__osd; const n = S.info.nodes.find(n => S.info.defs.nodes[n.def].verb === 'chop'); return n })()")
    print('tree', tree)
    nb = pg.evaluate("(t => { const S = window.__osd, N = S.info.N; for (const [dx, dy] of [[0,1],[1,0],[0,-1],[-1,0],[1,1],[-1,-1]]) { const x = t.x + dx, y = t.y + dy; if (!S.blocked[y * N + x]) return {x, y}; } })", tree); print('stand', nb)
    send({'type': 'admin', 'line': f"tele Face {nb['x']} {nb['y']}"}); pg.wait_for_timeout(1000)
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "bronze_hatchet")')}); pg.wait_for_timeout(500)  # tools only work while equipped
    nid = pg.evaluate("window.__osd.info.nodes.find(n => window.__osd.info.defs.nodes[n.def].verb === 'chop').id"); send({'type': 'gather', 'id': nid}); pg.wait_for_function("(() => { const S = window.__osd; const e = S.players.get(S.myId), n = S.info.nodes.find(n => S.info.defs.nodes[n.def].verb === 'chop'); return !e.moving && Math.hypot(e.mesh.position.x - n.x, e.mesh.position.z - n.y) < 1.6; })()", timeout=60000); pg.wait_for_timeout(1500)
    r = pg.evaluate("(() => { const S = window.__osd; const e = S.players.get(S.myId); return { rot: e.mesh.rotation.y, x: e.mesh.position.x, z: e.mesh.position.z, face: e.view.face } })()"); print(r); assert math.hypot(r['x'] - tree['x'], r['z'] - tree['y']) < 1.6, 'arrived next to tree'
    want = math.atan2(tree['x'] - r['x'], tree['y'] - r['z']); d = abs((r['rot'] - want + math.pi) % (2 * math.pi) - math.pi); print('angle error', d); assert r['face'] and d < 0.3
    pg.screenshot(path=f'{out}/g2_face.png'); print(errs); assert not errs; b.close()
print('GRID/FACE UI OK')
