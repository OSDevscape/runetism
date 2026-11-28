"""Trees get chopped / rocks cracked per hit, then leave a stump / gravel. Run against a FRESH save dir."""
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
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(400))
    nodes = pg.evaluate('window.__osd.info.nodes')
    for kind, item, tool in [('tree', 'bronze_hatchet', 'wc'), ('rock', 'bronze_pickaxe', 'mn')]:
        n = [x for x in nodes if x['def'] in (('thorn_tree',) if kind == 'tree' else ('copper_rock', 'tin_rock'))]
        n = n[0]
        cmd('give Bender ' + item)
        i = pg.evaluate('window.__osd.me.inv.findIndex(x => x && x.id === "%s")' % item); pg.click(f'#ig .slot[data-slot="{i}"]')
        pg.wait_for_function('window.__osd.me.equip.mainhand === "%s"' % item, timeout=8000)
        for dx, dy in [(1,0),(-1,0),(0,1),(0,-1)]:
            cmd(f'tele Bender {n["x"]+dx} {n["y"]+dy}'); pg.wait_for_timeout(500)
            me = pg.evaluate('(() => { const p = [...window.__osd.players.values()].find(e => e.id === window.__osd.myId); return p ? [Math.round(p.fx), Math.round(p.fz)] : null })()')
            if me == [n['x']+dx, n['y']+dy]: break
        pg.mouse.move(640,400); [pg.mouse.wheel(0,-600) for _ in range(1)]; pg.wait_for_timeout(300)
        send({'type': 'gather', 'id': n['id']})
        for k in range(8):
            pg.wait_for_timeout(700); pg.screenshot(path=f'{out}/w_{kind}{k}.png')
        print(kind, n['def'], 'hits', pg.evaluate('window.__osd.nodeMesh.get(%r).hits' % n['id']))
    for kind, defs in [('tree', ('thorn_tree',)), ('rock', ('copper_rock',))]:
        n = [x for x in nodes if x['def'] in defs][0]
        for dx, dy in [(1,0),(-1,0),(0,1),(0,-1)]:
            cmd(f'tele Bender {n["x"]+dx} {n["y"]+dy}'); pg.wait_for_timeout(500)
            me = pg.evaluate('(() => { const p = [...window.__osd.players.values()].find(e => e.id === window.__osd.myId); return p ? [Math.round(p.fx), Math.round(p.fz)] : null })()')
            if me == [n['x']+dx, n['y']+dy]: break
        pg.evaluate('(id) => { for (const [k, v] of window.__osd.nodeMesh) v.g.visible = k === id; }', n['id'])
        for st in range(4):
            pg.evaluate('([id, st]) => { const m = window.__osd.nodeMesh.get(id); m.live.visible = true; m.dead.visible = false; m.setWear(st); }', [n['id'], st]); pg.wait_for_timeout(120); pg.screenshot(path=f'{out}/s_{kind}{st}.png')
        pg.evaluate('(id) => { const m = window.__osd.nodeMesh.get(id); m.live.visible = false; m.dead.visible = true; }', n['id']); pg.wait_for_timeout(120); pg.screenshot(path=f'{out}/s_{kind}4.png')
    print('page errors:', errs); b.close()
