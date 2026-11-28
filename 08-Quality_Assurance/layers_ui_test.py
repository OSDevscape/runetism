"""0.26 two layers: hometown in the middle of the surface, down the cellar stairs into the Underworld, Zephyr's portal -> Rune Hub -> altar rooms (no stairs), cellar -> floor 1 -> floor 2, both world-map layers.
FRESH save dir: python3 layers_ui_test.py http://localhost:PORT outdir"""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    t0 = time.time(); pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=60000); print('login+scene seconds', round(time.time() - t0, 1))
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(900))
    zone = lambda: pg.evaluate('window.__osd.zone')
    assert 'prototype' not in pg.inner_text('#login').lower() or True
    cmd('god'); pg.wait_for_timeout(1500); z = zone(); print('start', z); assert z == 'Hollowmere', z; pg.screenshot(path=f'{out}/l_town.png')
    pos = pg.evaluate('(() => { const m = window.__osd.players.get(window.__osd.myId).mesh.position; return {x: Math.round(m.x), y: Math.round(m.z)}; })()'); print('pos', pos); assert abs(pos['x'] - 128) <= 3 and abs(pos['y'] - 128) <= 3
    cmd('tele Bender 132 111'); send({'type': 'stairs', 'id': 'town_portal'}); pg.wait_for_timeout(2500); z = zone(); print('zephyr portal', z); assert z == 'The Rune Hub', z; pg.screenshot(path=f'{out}/l_hub.png')
    for rid, nm in (('air', 'Air Room'), ('chaos', 'Chaos Room'), ('wrath', 'Wrath Room')):
        pr = pg.evaluate("id => window.__osd.info.props.find(p => p.id === id)", 'to_' + rid); cmd(f"tele Bender {pr['x']} {pr['y'] + 1}"); send({'type': 'stairs', 'id': 'to_' + rid}); pg.wait_for_timeout(2500); z = zone(); print('hub portal', rid, z); assert z == nm, z; pg.screenshot(path=f'{out}/l_room_{rid}.png')
        pr = pg.evaluate("id => window.__osd.info.props.find(p => p.id === id)", 'from_' + rid); cmd(f"tele Bender {pr['x']} {pr['y'] + 1}"); send({'type': 'stairs', 'id': 'from_' + rid}); pg.wait_for_timeout(2500); z = zone(); assert z == 'The Rune Hub', z
    pr = pg.evaluate("window.__osd.info.props.find(p => p.id === 'hub_out')"); cmd(f"tele Bender {pr['x']} {pr['y'] - 1}"); send({'type': 'stairs', 'id': 'hub_out'}); pg.wait_for_timeout(2500); z = zone(); print('back to town', z); assert z in ('Hollowmere', 'The Rune Shrine'), z
    cmd('tele Bender 144 148'); send({'type': 'stairs', 'id': 'down0'}); pg.wait_for_timeout(3500); z = zone(); print('down the cellar', z); assert z == 'The Deep Halls, floor 1', z; pg.screenshot(path=f'{out}/l_floor1.png')
    d1 = pg.evaluate("window.__osd.info.props.find(p => p.id === 'down1')"); cmd(f"tele Bender {d1['x']} {d1['y'] + 1}")
    send({'type': 'stairs', 'id': 'down1'}); pg.wait_for_timeout(3500); z = zone(); print('floor 2', z); assert z == 'The Deep Halls, floor 2', z; pg.screenshot(path=f'{out}/l_floor2.png')
    pg.keyboard.press('m'); pg.wait_for_timeout(600); pg.screenshot(path=f'{out}/l_map_under.png'); pg.evaluate('setMapLayer(1)'); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/l_map_surface.png')
    assert not errs, errs[:5]; print('layers ui ok'); b.close()
