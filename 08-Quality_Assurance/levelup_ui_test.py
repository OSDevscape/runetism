"""Headless-Chrome test of build 0.10.0 (level-up fireworks, flashing skill, unlock popup). Fresh save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Lvl'); pg.fill('#pw', 'levelpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    ev = lambda o: pg.evaluate('o => window.__osd.fireEvent(o)', o)
    me = pg.evaluate('window.__osd.myId')
    # level 1->10 in mining: new rocks etc.
    ev({'type': 'levelup', 'skill': 'mining', 'level': 15, 'from': 14}); ev({'type': 'fireworks', 'id': me, 'skill': 'mining', 'level': 15, 'big': False}); pg.wait_for_timeout(1500)
    assert 'flash' in pg.get_attribute('#tabs button[data-t="skills"]', 'class'), 'tab should flash'
    pg.click('#tabs button[data-t="skills"]'); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelectorAll('.skill.flash').length") == 1
    pg.screenshot(path=f'{out}/l1_flash.png')
    pg.click('.skill.flash'); pg.wait_for_timeout(300)
    t = pg.inner_text('#unlockBody'); print(t.replace('\n', ' | ')[:300]); assert 'Iron' in t and 'level 15' in t
    pg.screenshot(path=f'{out}/l2_popup.png')
    pg.click('#uAll'); pg.wait_for_timeout(300); t = pg.inner_text('#unlockBody'); assert 'Coming up' in t or 'You can do now' in t; pg.screenshot(path=f'{out}/l3_all.png')
    pg.click('#uOk'); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelectorAll('.skill.flash').length") == 0 and 'flash' not in pg.get_attribute('#tabs button[data-t="skills"]', 'class')
    # a level with nothing new must not flash
    ev({'type': 'levelup', 'skill': 'mining', 'level': 16, 'from': 15}); pg.wait_for_timeout(200)
    assert 'flash' not in pg.get_attribute('#tabs button[data-t="skills"]', 'class')
    # level 99 big show
    ev({'type': 'fireworks', 'id': me, 'skill': 'woodcutting', 'level': 99, 'big': True}); pg.wait_for_timeout(2500); pg.screenshot(path=f'{out}/l4_big99.png')
    # every skill's unlock list builds
    n = pg.evaluate("Object.fromEntries(Object.keys(window.__osd.info.defs.skills).map(s => [s, window.__osd.unlocksFor(s).length]))"); print('unlock counts', n); assert all(v > 0 for k, v in n.items() if k not in ('vigor','slayer','guard','might','blade')), n
    print('errors', errs); assert not errs
    b.close()
print('LEVELUP UI OK')
