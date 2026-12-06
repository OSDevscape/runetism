"""Shops: icon+name tiles, click -> detail panel; modal headers stay put while scrolling. FRESH save dir."""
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
    cmd('quest Bender done')  # shops stay shut until Friendly Faces is finished
    n = pg.evaluate('window.__osd.info.npcs.find(x=>x.sells && x.sells.length>5)'); print('npc', n['id'], len(n['sells']))
    cmd(f'tele Bender {n["x"]} {n["y"]+1}'); cmd('give Bender gold 5000')
    send({'type': 'npc', 'id': n['id']}); pg.wait_for_selector('#npcBody .shoptile, #npcModal .shoptile', timeout=8000)
    pg.evaluate("document.getElementById('guideModal').style.display = 'none'"); pg.screenshot(path=f'{out}/s1_tiles.png')
    pg.click('#npcModal .shoptile >> nth=2'); pg.wait_for_selector('#itemModal [data-ib]', timeout=5000); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/s2_panel.png')
    g0 = pg.evaluate('window.__osd.me.inv.filter(s=>s&&s.id==="gold").reduce((a,s)=>a+s.qty,0)'); pg.click('#itemModal [data-ib="1"]'); pg.wait_for_timeout(700)
    g1 = pg.evaluate('window.__osd.me.inv.filter(s=>s&&s.id==="gold").reduce((a,s)=>a+s.qty,0)'); print('gold', g0, '->', g1); assert g1 < g0
    pg.click('#itemModal .x'); pg.evaluate("document.getElementById('npcModal').insertAdjacentHTML('beforeend', '<div style=\"height:900px\">tall</div>'); document.getElementById('npcModal').scrollTop = 300"); pg.wait_for_timeout(300)
    top = pg.evaluate("(() => { const m = document.getElementById('npcModal'), h = m.querySelector('h3'); return [m.scrollTop, h.getBoundingClientRect().top - m.getBoundingClientRect().top]; })()"); print('scroll,h3 offset', top)
    pg.screenshot(path=f'{out}/s3_scrolled.png')
    print('page errors:', errs); b.close()
