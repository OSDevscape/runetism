"""Storage chest: 5 bags of 60 (tabs) and the custom X click amount. Run against a FRESH save dir."""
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
    pg.wait_for_timeout(1500)
    send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_function("document.getElementById('chestModal').style.display === 'block'", timeout=15000)
    pg.fill('#pinA', '1234'); pg.fill('#pinB', '1234'); pg.click('#pinGo'); pg.wait_for_selector('.cbags', timeout=8000)
    tabs = pg.inner_text('.cbags'); print(tabs.replace('\n', ' ')); assert 'Bag 1' in tabs and 'Bag 5' in tabs
    assert pg.locator('#cgrid .slot').count() == 60, pg.locator('#cgrid .slot').count()
    assert '300 slots' in pg.inner_text('#chestBody h3')
    pg.click('.cbags [data-bag="2"]'); pg.wait_for_timeout(200); assert pg.locator('#cgrid .slot').first.get_attribute('data-i') == '120'
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(900))
    cmd('give Bender bronze_arrow 500'); pg.wait_for_timeout(500)
    assert 'X' in pg.inner_text('.cqty') and pg.locator('#chX').count() == 0
    pg.click('.cqty [data-q="x"]'); pg.wait_for_selector('#chX'); pg.fill('#chX', '37')
    idx = pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "bronze_arrow")')
    pg.click(f'.cgrid.pack .slot[data-i="{idx}"]'); pg.wait_for_timeout(800)
    got = pg.evaluate('window.__osd.chest.items.filter(Boolean).map(s => s.id + ":" + s.qty)'); print(got); assert got == ['bronze_arrow:37'], got
    # drag onto bag tabs: pack -> Bag 3, Bag 3 -> Bag 5, Bag 5 -> pack
    cmd('give Bender bone 1'); pg.wait_for_timeout(400)
    where = lambda id: pg.evaluate(f'window.__osd.chest.items.findIndex(s => s && s.id === "{id}")')
    bi = pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "bone")')
    pg.drag_and_drop(f'.cgrid.pack .slot[data-i="{bi}"]', '.cbags [data-bag="2"]'); pg.wait_for_timeout(700); assert where('bone') == 120, where('bone')
    pg.drag_and_drop('.cbags [data-bag="4"]', '.cbags [data-bag="4"]')  # no-op safety
    pg.click('.cbags [data-bag="2"]'); pg.wait_for_timeout(300)
    pg.drag_and_drop('#cgrid .slot[data-i="120"]', '.cbags [data-bag="4"]'); pg.wait_for_timeout(700); assert where('bone') == 240, where('bone')
    pg.click('.cbags [data-bag="4"]'); pg.wait_for_timeout(300)
    pg.drag_and_drop('#cgrid .slot[data-i="240"]', '#packLbl'); pg.wait_for_timeout(700); assert where('bone') == -1
    assert pg.evaluate('window.__osd.me.inv.some(s => s && s.id === "bone")')
    pg.screenshot(path=f'{out}/bags.png'); print('page errors:', errs); assert not errs; b.close()
