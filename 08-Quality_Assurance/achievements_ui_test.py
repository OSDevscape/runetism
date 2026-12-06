"""0.23 achievements: admin setall unlocks level achievements live; the Skills tab lists them. FRESH save dir: python3 achievements_ui_test.py http://localhost:PORT outdir"""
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
    before = pg.evaluate('Object.keys(window.__osd.me.ach || {}).length')
    send({'type': 'admin', 'line': 'setall Bender 99'}); pg.wait_for_timeout(2500)
    after = pg.evaluate('Object.keys(window.__osd.me.ach || {}).length'); total = pg.evaluate('window.__osd.info.achievements.length')
    print('unlocked', before, '->', after, 'of', total); assert after > before + 100
    pg.click('#tabs button[data-t=journal]'); pg.wait_for_timeout(400)
    n = pg.evaluate("document.querySelectorAll('#panel .eqrow').length"); print('rows', n); assert n >= total
    pg.screenshot(path=f'{out}/ach.png'); pg.click('[data-j=quests]'); pg.wait_for_timeout(300); qt = pg.inner_text('#panel'); assert 'Friendly Faces' in qt and 'Quest point' in qt, qt; pg.click('[data-j=acct]'); pg.wait_for_timeout(300); t = pg.inner_text('#panel'); assert 'Time played' in t and 'Sessions' in t and 'Monsters discovered' in t, t; pg.screenshot(path=f'{out}/acct.png'); assert not errs, errs; print('achievements ui ok'); b.close()
