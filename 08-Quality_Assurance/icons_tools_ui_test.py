"""Build 0.15.0: Config + Admin icons by the minimap, and tools held in hand while used (real client)."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    # 0.29: the side tabs are a 5 x 2 grid of custom icons (no words); Map and Bestiary open pop-ups; Config and Admin sit in the grid
    tabs = pg.evaluate("[...document.querySelectorAll('#tgrid button[data-t]')].map(b => [b.dataset.t, b.textContent, b.style.backgroundImage.startsWith('url(\"data:image/png')])"); print(tabs)
    assert [t[0] for t in tabs] == ['inventory', 'equipment', 'skills', 'map', 'bestiary', 'combat', 'magic', 'journal', 'settings', 'admin'], tabs
    assert all(t[1] == '' and t[2] for t in tabs), 'icons only, no words'
    rows = pg.evaluate("[...new Set([...document.querySelectorAll('#tgrid button')].map(b => Math.round(b.getBoundingClientRect().top)))].length"); assert rows == 2, rows
    assert pg.evaluate("document.getElementById('icoCfg').getBoundingClientRect().top > document.getElementById('minimap').getBoundingClientRect().bottom - 2"), 'Config is below the minimap'
    pg.click('#icoCfg'); pg.wait_for_timeout(300); assert pg.evaluate("window.__osd.tab") == 'settings' and pg.evaluate("document.getElementById('icoCfg').classList.contains('on')"); pg.screenshot(path=f'{out}/i1_config.png')
    pg.click('#icoAdmin'); pg.wait_for_timeout(300); assert pg.evaluate("window.__osd.tab") == 'admin' and 'Administrator' in pg.inner_text('#panel')
    pg.click('#icoAdmin'); pg.wait_for_timeout(300); assert pg.evaluate("window.__osd.tab") == 'inventory'   # click again goes back to the Pack
    # tools in hand: stand next to a tree and a fishing spot (bypass walking with admin tele)
    nodes = pg.evaluate("window.__osd.info.nodes"); tree = next(n for n in nodes if n['def'] == 'thorn_tree'); spot = next(n for n in nodes if n['def'] == 'shrimp_spot')
    def hold(): return pg.evaluate("(() => { const e = window.__osd.players.get(window.__osd.myId); return [e.hold ?? null, e.model.userData.parts.holding ?? null, !!e.model.userData.parts.toolG, e.model.userData.parts.weapon.visible]; })()")
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "bronze_hatchet")')}); pg.wait_for_timeout(500)  # tools only work while equipped
    send({'type': 'admin', 'line': f"tele Bender {tree['x']} {tree['y'] + 1}"}); pg.wait_for_timeout(800); send({'type': 'gather', 'id': tree['id']}); pg.wait_for_timeout(2500)
    assert not errs, errs
    h = hold(); print('tree', h); assert h[0] == 'bronze_hatchet' and h[1] == 'bronze_hatchet' and h[2] and not h[3], h; pg.screenshot(path=f'{out}/i2_hatchet.png')
    send({'type': 'move', 'x': tree['x'] + 3, 'y': tree['y'] + 3}); pg.wait_for_timeout(2500); h = hold(); print('idle', h); assert h[0] == 'bronze_hatchet' and h[2], h  # an equipped tool stays in hand
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "small_net")')}); pg.wait_for_timeout(500)  # tools only work while equipped
    h = None
    for dx, dy in [(0, 1), (1, 0), (-1, 0), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)]:   # some neighbours are water; find one we can stand on
        send({'type': 'admin', 'line': f"tele Bender {spot['x'] + dx} {spot['y'] + dy}"}); pg.wait_for_timeout(600); send({'type': 'gather', 'id': spot['id']}); pg.wait_for_timeout(1800)
        h = hold()
        if h[0]: break
    print('spot', h); assert h[0] == 'small_net' and h[2], h; pg.screenshot(path=f'{out}/i3_net.png')
    print(errs); assert not errs; b.close()
print('ICONS + TOOLS UI OK')
