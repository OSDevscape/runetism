"""Headless-Chrome test of Prayer + bones through the real UI. Run against a FRESH save dir: python3 prayer_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(350))
    inv = lambda: pg.evaluate('window.__osd.me.inv.filter(Boolean).reduce((a,s)=>{a[s.id]=(a[s.id]||0)+s.qty;return a},{})')
    assert pg.evaluate('Object.keys(window.__osd.info.defs.skills).length') == 18
    cmd('give Bender bone 2'); cmd('give Bender void_bones 1'); cmd('give Bender warden_bones 1')
    pg.click('#tabs button[data-t="inventory"]'); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/p1_bones.png')
    # left-click a bone = bury
    slot = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'void_bones')")
    pg.click(f'#ig .slot[data-slot="{slot}"]'); pg.wait_for_timeout(900)
    assert not inv().get('void_bones'), 'bone buried'
    xp = pg.evaluate('window.__osd.me.skills.prayer'); print('prayer xp', xp); assert abs(xp - 90) < 0.01
    # context menu has Bury
    slot = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'bone')")
    pg.click(f'#ig .slot[data-slot="{slot}"]', button='right'); pg.wait_for_timeout(300); assert 'Bury' in pg.inner_text('body')
    pg.keyboard.press('Escape'); pg.mouse.click(5, 5); pg.wait_for_timeout(200)
    pg.click('#tabs button[data-t="skills"]'); pg.wait_for_timeout(400); assert pg.locator('#panel [data-s="prayer"]').count() == 1; pg.screenshot(path=f'{out}/p2_skills.png')
    pg.click('#tabs button[data-t="magic"]'); pg.wait_for_timeout(400); t = pg.inner_text('#panel'); assert 'max hit' in t, t[:200]; print([l for l in t.split('\n') if 'max hit' in l][:2])
    assert not errs, errs; print('prayer ui ok'); b.close()
