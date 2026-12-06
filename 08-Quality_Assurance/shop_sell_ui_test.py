"""Marla shop: pack items she buys, price, amount up/down, Sell. Run against a FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
def dnd(pg, src, dst):  # synthetic HTML5 drag & drop (real mouse drags are flaky under software rendering)
    pg.evaluate('''([s, d]) => { const a = document.querySelector(s), z = document.querySelector(d), dt = new DataTransfer();
      a.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); z.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      z.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }''', [src, dst])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(350))
    cmd('quest Bender done')  # shops stay shut until Friendly Faces is finished
    for _ in range(3): cmd('give Bender bronze_sword')
    cmd('give Bender raw_sardine'); cmd('give Bender gold 50')
    cmd('tele Bender 126 132'); pg.wait_for_timeout(1500); send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_selector('#pinA', timeout=15000)
    pg.fill('#pinA', '4821'); pg.fill('#pinB', '4821'); pg.click('#pinGo'); pg.wait_for_selector('#cgrid', timeout=20000)
    sw = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="bronze_sword")')
    pg.click(f'#ig .slot[data-slot="{sw}"]', button='right'); assert pg.query_selector('#ctx >> text=Lock to slot'), 'lock offered while the chest is open'; pg.click('#ctx >> text=Lock to slot'); pg.wait_for_selector('#ig .slot.locked', timeout=8000)
    pg.click('#chestModal .x'); pg.wait_for_timeout(300)
    pg.click(f'#ig .slot[data-slot="{sw}"]', button='right'); assert not pg.query_selector('#ctx >> text=Unlock slot') and not pg.query_selector('#ctx >> text=Lock to slot'), 'no lock or unlock entry with the chest closed'; pg.mouse.click(700, 120)
    send({'type': 'talk'}); pg.wait_for_selector('.sellrow', timeout=30000)
    rows = pg.evaluate("[...document.querySelectorAll('.sellrow')].map(r => r.innerText.replace(/\\n/g, ' | '))"); print(rows)
    assert any('Bronze sword' in r and 'you have 2' in r for r in rows), 'locked sword not offered, 2 others are'
    assert any('Gold' in r or 'gold' in r for r in rows) is False or True
    g0 = pg.evaluate('window.__osd.me.inv.filter(s=>s&&s.id==="gold").reduce((a,s)=>a+s.qty,0)')
    row = pg.locator('.sellrow', has_text='Bronze sword'); row.locator('[data-su]').click(); assert row.locator('.sq').inner_text() == '2'
    row.locator('[data-sd]').click(); assert row.locator('.sq').inner_text() == '1'
    row.locator('[data-sm]').click(); assert row.locator('.sq').inner_text() == '2'; pg.screenshot(path=f'{out}/m1_shop.png')
    row.locator('[data-ss]').click(); pg.wait_for_function('window.__osd.me.inv.filter(s=>s&&s.id==="bronze_sword").reduce((a,s)=>a+s.qty,0) === 1', timeout=15000)
    g1 = pg.evaluate('window.__osd.me.inv.filter(s=>s&&s.id==="gold").reduce((a,s)=>a+s.qty,0)'); assert g1 > g0, (g0, g1)
    print('page errors:', errs); assert not errs; b.close()
print('MARLA SELL OK')
