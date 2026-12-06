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
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    prop = lambda id: pg.evaluate('id => window.__osd.info.props.find(p => p.id === id)', id)
    me = lambda: pg.evaluate("(() => { const v = window.__osd.players.get(window.__osd.myId).view; return [v.x, v.y] })()")
    assert pg.evaluate('window.__osd.info.N') == 512
    send({'type': 'admin', 'line': 'god Bender'})
    for stair in ['down0', 'down1']:
        s = prop(stair); assert s, stair
        send({'type': 'admin', 'line': f"tele Bender {s['x']} {s['y'] - 1}"}); pg.wait_for_timeout(1200)
        send({'type': 'stairs', 'id': stair}); d = s['dest']
        pg.wait_for_function('d => { const v = window.__osd.players.get(window.__osd.myId).view; return v.x === d.x && v.y === d.y }', arg=d, timeout=15000)
        print(stair, '->', me(), pg.evaluate('window.__osd.zone'))
        pg.screenshot(path=f"{out}/d_{stair}.png")
    r = prop('rope2'); send({'type': 'admin', 'line': f"tele Bender {r['x']} {r['y'] + 1}"}); pg.wait_for_timeout(1200)
    send({'type': 'stairs', 'id': 'rope2'}); pg.wait_for_function('d => { const v = window.__osd.players.get(window.__osd.myId).view; return v.x === d.x && v.y === d.y }', arg=r['dest'], timeout=15000)
    print('after rope', me(), pg.evaluate('window.__osd.zone'))
    print(errs); assert not errs; b.close()
print('DUNGEON UI OK')
