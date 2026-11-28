"""Headless-Chrome test: skill cape worn + skilling pet following. Run on a FRESH save dir: python3 capes_pets_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(500))
    cmd('setall Bender 99'); cmd('give Bender mining_cape 1'); cmd('give Bender maxed_cape 1'); cmd('givepet Bender all')
    pg.wait_for_function('window.__osd.me.pets && window.__osd.me.pets.length === 12', timeout=8000)
    slot = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'mining_cape')"); send({'type': 'equip', 'slot': slot}); pg.wait_for_function("window.__osd.me.equip && window.__osd.me.equip.back === 'mining_cape'", timeout=6000)
    assert pg.evaluate('window.__osd.me.equip.back') == 'mining_cape'
    pg.click('#tabs button[data-t="skills"]'); pg.wait_for_timeout(500)
    pg.click('#petToggle'); t = pg.inner_text('#panel'); assert 'Skilling pets (12/12)' in t, t[-300:]
    assert pg.evaluate('window.__osd.me.pet') == 'rocky', 'first pet follows'
    pg.click('#panel [data-pet="rocky"]'); pg.wait_for_timeout(700); assert not pg.evaluate('window.__osd.me.pet'), 'click again sends it away'
    pg.click('#panel [data-pet="owlet"]'); pg.wait_for_timeout(700); assert pg.evaluate('window.__osd.me.pet') == 'owlet'
    pg.click('#tabs button[data-t="equipment"]'); pg.wait_for_timeout(400); assert 'Cape' in pg.inner_text('#panel')
    pg.wait_for_timeout(800); pg.screenshot(path=f'{out}/cp_world.png')
    assert not errs, errs[:5]; print('capes+pets ui ok'); b.close()
