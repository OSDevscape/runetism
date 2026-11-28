"""Essence bag: open from the pack, put essence in, take it out. Run against a FRESH save dir."""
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
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(450))
    cmd('give Bender essence_bag_medium'); cmd('give Bender runic_cloth 3'); cmd('give Bender rune_essence 20')
    i = pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "essence_bag_medium")'); pg.click(f'#ig .slot[data-slot="{i}"]'); pg.wait_for_selector('#ebIn', timeout=6000)
    pg.screenshot(path=f'{out}/e1_open.png')
    pg.click('#ebIn'); pg.wait_for_timeout(700); print('bag', pg.evaluate('window.__osd.ebag'))
    assert pg.evaluate('window.__osd.ebag.n') == 12, 'medium holds 12'; pg.screenshot(path=f'{out}/e2_filled.png')
    pg.click('#ebOut'); pg.wait_for_timeout(700); assert pg.evaluate('window.__osd.ebag.n') == 0
    print('pack essence', pg.evaluate('window.__osd.me.inv.filter(s=>s&&s.id==="rune_essence").reduce((a,s)=>a+s.qty,0)'))
    print('page errors:', errs); b.close()
