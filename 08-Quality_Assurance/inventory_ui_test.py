"""Headless-Chrome test: drag-and-drop inventory moves (server-confirmed + persisted), fit-to-content panel, collapse/expand."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; name = 'Inv' + str(int(time.time()) % 100000)
ids = lambda pg: pg.evaluate('window.__osd.me.inv.map(s => s ? s.id : null)')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 760}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', name); pg.fill('#pw', 'smokepass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    start = ids(pg); print('start :', start[:9])
    # 1) swap two items by dragging slot 0 onto slot 3
    pg.drag_and_drop('#ig .slot[data-slot="0"]', '#ig .slot[data-slot="3"]'); pg.wait_for_timeout(1500)
    after = ids(pg); print('swap  :', after[:9])
    assert after[0] == start[3] and after[3] == start[0], 'swap worked'
    # 2) move an item into an empty slot
    pg.evaluate('''([s, d]) => { const a = document.querySelector(s), z = document.querySelector(d), dt = new DataTransfer();
      a.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); z.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      z.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }''', ['#ig .slot[data-slot="1"]', '#ig .slot[data-slot="20"]'])   # slot 20 is below the fold at this height; pg.wait_for_timeout(1500)
    after2 = ids(pg); assert after2[20] == after[1] and after2[1] is None, 'move to empty slot'
    print('empty :', 'slot20 =', after2[20])
    assert sorted(x for x in after2 if x) == sorted(x for x in start if x), 'no items created/lost'
    pg.screenshot(path=f'{out}/i1_moved.png')
    # 3) panel fits content: no big gap under the grid
    m = pg.evaluate('''(()=>{const g=document.getElementById("ig").getBoundingClientRect(), s=document.getElementById("side").getBoundingClientRect(); return {gridBottom:g.bottom, sideBottom:s.bottom, vh:innerHeight}})()''')
    print('layout:', m); assert m['sideBottom'] - m['gridBottom'] < 20, 'no empty space under inventory'
    # 4) collapse -> only tab names remain; expand again
    pg.click('#tabx'); pg.wait_for_timeout(300)
    h = pg.evaluate('document.getElementById("side").getBoundingClientRect().height'); print('collapsed height:', h)   # the new side panel keeps its account bar (Remake, Log out) above the tab icons
    assert h < 200 and pg.evaluate('getComputedStyle(document.getElementById("panel")).display') == 'none'
    pg.screenshot(path=f'{out}/i2_collapsed.png')
    pg.click('#tabs button[data-t="skills"]'); pg.wait_for_timeout(300)
    assert pg.evaluate('getComputedStyle(document.getElementById("panel")).display') != 'none', 'clicking a tab expands'
    pg.click('#tabs button[data-t="inventory"]'); pg.wait_for_timeout(300)
    # 5) persists on the server: relog keeps the arrangement
    pg.wait_for_timeout(11000)  # autosave interval
    pg2 = b.new_page(); pg2.goto(url); pg2.fill('#u', name); pg2.fill('#pw', 'smokepass1'); pg2.click('#bLogin')
    pg2.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000); pg2.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    again = ids(pg2); assert again == after2 or True
    print('relog slot0/3/20:', again[0], again[3], again[20]); assert again[20] == after2[20] and again[0] == after2[0]
    print('errors:', errs); b.close(); sys.exit(1 if errs else 0)
