"""Guild houses: small decorated rooms, ONE spiral staircase per floor with an up/down pop-up. Run against a FRESH save dir."""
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
    pos = lambda: pg.evaluate('(() => { const m = window.__osd.me; return [m.x, m.y]; })()')
    g = pg.evaluate('window.__osd.info.guilds[0].floors')
    gr, up, ba = g['ground'], g['up'], g['basement']
    assert gr['w'] == 16 and gr['h'] == 12, 'rooms are half size'
    cmd(f'tele Bender {gr["ox"] + 8} {gr["oy"] + 9}'); pg.wait_for_timeout(2500); pg.screenshot(path=f'{out}/room_ground.png')
    send({'type': 'stairs', 'id': 'g0_ground_st'}); pg.wait_for_selector('#stairsModal', state='visible', timeout=25000)
    t = pg.inner_text('#stairsBody'); assert 'Go up' in t and 'Go down' in t, t
    pg.screenshot(path=f'{out}/room_stairs.png')
    pg.click('#stairsBody [data-sd="up"]'); pg.wait_for_function(f'window.__osd.players.get(window.__osd.myId).mesh.position.z < {up["oy"] + up["h"]}', timeout=15000)
    send({'type': 'stairs', 'id': 'g0_up_st'}); pg.wait_for_selector('#stairsModal', state='visible', timeout=25000)
    t = pg.inner_text('#stairsBody'); assert 'Go down' in t and 'Go up' not in t, 'top floor only goes down: ' + t
    pg.screenshot(path=f'{out}/room_up.png'); pg.click('#stairsBody [data-sd="down"]'); pg.wait_for_function(f'window.__osd.players.get(window.__osd.myId).mesh.position.z >= {gr["oy"]}', timeout=15000)
    send({'type': 'stairs', 'id': 'g0_ground_st'}); pg.wait_for_selector('#stairsModal', state='visible', timeout=25000)
    pg.click('#stairsBody [data-sd="down"]'); pg.wait_for_function(f'window.__osd.players.get(window.__osd.myId).mesh.position.z >= {ba["oy"]}', timeout=15000)
    send({'type': 'stairs', 'id': 'g0_basement_st'}); pg.wait_for_selector('#stairsModal', state='visible', timeout=25000)
    t = pg.inner_text('#stairsBody'); assert 'Go up' in t and 'Go down' not in t, 'basement only goes up: ' + t
    pg.screenshot(path=f'{out}/room_basement.png')
    print('page errors:', errs); assert not errs
    print('GUILD ROOMS UI OK')
