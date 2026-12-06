"""Tools are equipped like weapons + NPC storage is grouped. Run against a FRESH save dir."""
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
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(400))
    cmd('quest Bender done')  # shops stay shut until Friendly Faces is finished
    inv = lambda: pg.evaluate('window.__osd.me.inv.map(s => s && s.id)')
    # a pickaxe in the pack does nothing until it is equipped
    rock = pg.evaluate('(() => { const n = window.__osd.info.nodes.filter(n => n.def === "copper_rock"); return n.sort((a, b) => Math.hypot(a.x-128, a.y-128) - Math.hypot(b.x-128, b.y-128))[0]; })()')
    cmd(f'tele Bender {rock["x"]+1} {rock["y"]}'); pg.wait_for_timeout(800)
    send({'type': 'gather', 'id': rock['id']}); pg.wait_for_timeout(1500)
    chat = pg.inner_text('#chatlog')
    assert 'Equip your pickaxe first' in chat, chat[-300:]
    i = inv().index('bronze_pickaxe'); pg.click(f'#ig .slot[data-slot="{i}"]'); pg.wait_for_function('window.__osd.me.equip.mainhand === "bronze_pickaxe"', timeout=8000)
    send({'type': 'gather', 'id': rock['id']}); pg.wait_for_timeout(2500); pg.screenshot(path=f'{out}/t1_pickaxe_in_hand.png')
    pg.wait_for_function('(window.__osd.me.skills.mining || 0) > 0', timeout=40000)
    # NPC storage, grouped
    for it in ['bronze_hatchet', 'knife', 'hammer']: pass
    cmd('give Bender linen_hat'); cmd('give Bender air_rune 50'); cmd('give Bender wolf_hide 4')
    n = pg.evaluate('window.__osd.info.npcs.find(x=>x.id==="mage")'); cmd(f'tele Bender {n["x"]} {n["y"]+1}'); send({'type': 'npc', 'id': 'mage'}); pg.wait_for_selector('#npcModal [data-tab="store"]', timeout=25000)
    pg.wait_for_timeout(500)
    if pg.is_visible('#guideModal'): pg.click('#guideBody #gClose')
    pg.click('#npcModal [data-tab="store"]'); pg.wait_for_selector('.stgrp'); groups = pg.evaluate("[...document.querySelectorAll('#npcBody .stgrp')].map(e => e.textContent)"); print(groups)
    assert 'Runes' in groups and 'Staves' in groups, groups
    pg.screenshot(path=f'{out}/t2_npc_store.png')
    print('page errors:', errs); assert not errs; b.close()
print('TOOLS + NPC STORAGE OK')
