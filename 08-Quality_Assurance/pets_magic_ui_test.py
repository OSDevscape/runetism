"""Skills: Pets button toggles Skilling/Monsters sub-tabs; Magic: Stop Casting sits right under the sub-tabs. FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    pg.click('.ti[data-t="skills"]'); pg.wait_for_selector('#petToggle'); assert pg.locator('[data-pt]').count() == 0, 'collapsed by default'
    pg.click('#petToggle'); assert pg.locator('[data-pt]').count() == 2 and 'Monsters' in pg.inner_text('#panel')
    pg.click('[data-pt="monsters"]'); assert 'Not every monster' in pg.inner_text('#panel'); pg.click('[data-pt="skilling"]'); assert pg.locator('#panel [data-pet], #panel .eqrow').count() > 0
    pg.screenshot(path=f'{out}/p1_pets.png'); pg.click('#petToggle'); assert pg.locator('[data-pt]').count() == 0
    pg.click('.ti[data-t="magic"]'); pg.wait_for_selector('#spClear')
    y = pg.evaluate("() => [document.querySelector('#panel .sjt').getBoundingClientRect().bottom, document.getElementById('spClear').getBoundingClientRect().top, document.querySelector('#panel .recipe').getBoundingClientRect().top]")
    assert y[0] <= y[1] <= y[2] and y[1] - y[0] < 12 and 'Stop Casting' in pg.inner_text('#spClear'), y
    pg.click('[data-mt="alch"]'); assert pg.is_visible('#spClear')
    print('page errors:', errs); assert not errs; b.close()
print('PETS + MAGIC UI OK')
