"""Chest drag & drop (items stay where dropped) + guide 'don't pop up again' tick box. Run against a FRESH save dir."""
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
    cmd('give Bender raw_sardine'); cmd('give Bender gold 10'); pg.evaluate('() => 0'); cmd('tele Bender 126 132'); pg.wait_for_timeout(1500); send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_selector('#pinA', timeout=15000)
    pg.fill('#pinA', '4821'); pg.fill('#pinB', '4821'); pg.click('#pinGo'); pg.wait_for_selector('#cgrid', timeout=20000); pg.wait_for_timeout(300)
    si = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="raw_sardine")'); assert si >= 0
    dnd(pg, f'.cgrid.pack .slot[data-i="{si}"]', '#cgrid .slot[data-i="7"]'); pg.wait_for_function('window.__osd.chest.items[7]', timeout=15000)
    assert pg.evaluate('window.__osd.chest.items[7] && window.__osd.chest.items[7].id') == 'raw_sardine', 'deposit stays in dropped slot'
    dnd(pg, '#cgrid .slot[data-i="7"]', '#cgrid .slot[data-i="1"]'); pg.wait_for_function('window.__osd.chest.items[1]', timeout=15000)
    assert pg.evaluate('window.__osd.chest.items[1] && window.__osd.chest.items[1].id') == 'raw_sardine' and not pg.evaluate('window.__osd.chest.items[7]'), 'rearranged inside chest'
    dnd(pg, '#cgrid .slot[data-i="1"]', '.cgrid.pack .slot[data-i="20"]'); pg.wait_for_function('window.__osd.me.inv[20]', timeout=15000)
    assert pg.evaluate('window.__osd.me.inv[20] && window.__osd.me.inv[20].id') == 'raw_sardine', 'withdraw lands in dropped pack slot'
    pg.screenshot(path=f'{out}/c1_chest_dnd.png'); pg.click('#chestModal .x')
    # guide tick box
    n = pg.evaluate('window.__osd.info.npcs.find(x=>x.id==="woodcutter")'); cmd(f'tele Bender {n["x"]} {n["y"]+1}'); send({'type': 'npc', 'id': 'woodcutter'}); pg.wait_for_selector('#guideModal', state='visible', timeout=25000)
    assert pg.is_visible('#gNo'); pg.check('#gNo'); pg.click('#guideBody #gClose')
    assert pg.evaluate('localStorage.getItem("osd.noguide.Bender.woodcutter")') == '1'
    pg.click('#npcBody [data-guide]'); pg.wait_for_selector('#guideModal', state='visible'); assert pg.is_checked('#gNo'), 'tick remembered'
    print('page errors:', errs); assert not errs
    b.close()
print('CHEST DND + GUIDE TICK OK')
