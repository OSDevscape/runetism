"""Ammo slot: equip a quiver and an arrow from the pack, see the Ammo row. Run against a FRESH save dir."""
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
    slot = lambda id: pg.evaluate(f'window.__osd.me.inv.findIndex(s => s && s.id === "{id}")')
    pg.click(f'#ig .slot[data-slot="{slot("bronze_arrow")}"]'); pg.wait_for_timeout(500)
    assert pg.evaluate('window.__osd.me.equip.ammo') == 'bronze_arrow'
    pg.click(f'#ig .slot[data-slot="{slot("quiver_1")}"]'); pg.wait_for_timeout(500)
    assert pg.evaluate('window.__osd.me.equip.ammo') == 'quiver_1'
    pg.evaluate("document.querySelector('#tabs [data-t=equipment]').click()"); pg.wait_for_timeout(400)
    t = pg.inner_text('#panel'); print(t[:300].replace('\n', ' | ')); assert 'Ammo' in t and 'saves 25%' in t
    pg.screenshot(path=f'{out}/ammo.png'); print('page errors:', errs); b.close()
