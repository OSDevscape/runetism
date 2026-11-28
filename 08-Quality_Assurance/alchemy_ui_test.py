"""0.25 High Alchemy in the Magic tab. FRESH save dir: python3 alchemy_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=30000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(800))
    cmd('setlevel Bender magic 30'); cmd('give Bender nature_rune 5'); cmd('give Bender fire_rune 20'); cmd('give Bender steel_sword 2')
    marks = lambda: pg.evaluate("(window.__osd.me.inv.find(s => s && s.id === 'gold') || {qty: 0}).qty")
    pg.click('#tabs button[data-t=magic]'); pg.wait_for_timeout(500); S_ALCH = pg.query_selector('#panel button[data-mt=alch]'); S_ALCH and S_ALCH.click(); pg.wait_for_timeout(300)
    txt = pg.inner_text('#panel'); print(txt[-420:]); assert 'High Alchemy' in txt and 'nature' in txt
    pg.click('button[data-sp=high_alchemy]'); pg.wait_for_timeout(300)
    idx = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'steel_sword')")
    pg.click(f'#panel .slot >> nth={idx}') if pg.query_selector('#panel .slot') else None
    pg.wait_for_timeout(900); m = marks(); print('gold', m); assert m == int(180 * 0.75), m
    pg.screenshot(path=f'{out}/alchemy.png'); assert not errs, errs; print('alchemy ui ok'); b.close()
