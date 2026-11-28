"""Slot lock (right-click menu, padlock) + Deposit All Inventory / Equipped buttons in the chest. Run against a FRESH save dir."""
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
    cmd('give Bender raw_sardine'); cmd('give Bender bronze_helm'); pg.wait_for_timeout(300)
    si = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="raw_sardine")'); assert si >= 0
    # lock the sardine through the right-click menu
    pg.click(f'#ig .slot[data-slot="{si}"]', button='right'); pg.click('#ctx >> text=Lock to slot'); pg.wait_for_selector(f'#ig .slot.locked[data-slot="{si}"]', timeout=8000)
    pg.click(f'#ig .slot[data-slot="{si}"]', button='right'); assert not pg.query_selector('#ctx >> text=Deposit'), 'locked item has no Deposit entry'; pg.click('#chestBody h3')
    # chest: buttons are bottom right
    box = pg.evaluate("(() => { const r = document.querySelector('.cdep').getBoundingClientRect(), m = document.getElementById('chestBody').getBoundingClientRect(); return [r.right, m.right, r.top > document.querySelector('.cgrid.pack').getBoundingClientRect().top]; })()"); print(box)
    assert box[2] and abs(box[0] - box[1]) < 40, 'buttons sit bottom right'
    pg.click('#depInv'); pg.wait_for_function('window.__osd.chest.items.some(s => s && s.id === "bronze_helm")', timeout=15000)
    assert pg.evaluate('window.__osd.me.inv.some(s => s && s.id === "raw_sardine")'), 'locked sardine stayed in the pack'
    assert not pg.evaluate('window.__osd.me.inv.some(s => s && s.id === "bronze_helm")'), 'unlocked helm went in'
    pg.screenshot(path=f'{out}/c2_chest_lock.png')
    # equipped
    pg.click('#chestModal .x'); cmd('give Bender bronze_sword'); pg.wait_for_timeout(300)
    wi = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="bronze_sword")'); send({'type': 'equip', 'slot': wi}); pg.wait_for_function('window.__osd.me.equip.mainhand === "bronze_sword"', timeout=8000)
    send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_selector('#depEq', timeout=15000); pg.click('#depEq')
    pg.wait_for_function('!window.__osd.me.equip.mainhand', timeout=15000); assert pg.evaluate('window.__osd.chest.items.some(s => s && s.id === "bronze_sword")')
    # noted: the parchment toggle, then take many swords out into ONE slot
    send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_selector('#chNoted', timeout=15000)
    assert not pg.inner_text('.cdep').strip(), 'buttons carry icons, not words'
    cmd('give Bender bronze_sword'); pg.wait_for_timeout(300)
    pg.evaluate("() => { const c = window.__osd.chest; }")
    for _ in range(4):
        wi = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="bronze_sword")')
        if wi < 0: cmd('give Bender bronze_sword'); wi = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="bronze_sword")')
        send({'type': 'chestMove', 'dir': 'in', 'slot': wi}); pg.wait_for_timeout(250)
    pg.click('#chNoted'); pg.wait_for_selector('#chNoted.on')
    si2 = pg.evaluate('window.__osd.chest.items.findIndex(s => s && s.id === "bronze_sword")'); assert si2 >= 0
    pg.click(f'#cgrid .slot[data-i="{si2}"]'); pg.wait_for_selector('#notedDlg .ndbox'); assert not pg.evaluate('window.__osd.me.inv.some(s => s && s.id === "note_bronze_sword")'), 'nothing is taken until you confirm'
    pg.click('#ndUp'); pg.click('#ndDn'); pg.fill('#ndN', '2'); pg.press('#ndN', 'Tab'); assert pg.inner_text('#ndOk') == 'Take 2'; pg.screenshot(path=f'{out}/c4_noted_dialog.png')
    pg.click('#ndOk'); pg.wait_for_function('window.__osd.me.inv.some(s => s && s.id === "note_bronze_sword")', timeout=15000)
    n = pg.evaluate('window.__osd.me.inv.filter(s => s && s.id === "note_bronze_sword").map(s => s.qty)'); print('note stacks', n); assert n == [2], 'exactly the chosen amount became a note'
    pg.screenshot(path=f'{out}/c3_noted.png')
    print('page errors:', errs); assert not errs
    b.close()
print('CHEST LOCK + DEPOSIT ALL OK')
