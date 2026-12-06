"""Headless-Chrome test of build 0.6.0: popup X buttons close, leprechaun shop/storage window, Slayer Master window. Fresh save dir."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda line: (send({'type': 'admin', 'line': line}), pg.wait_for_timeout(350))
    cmd('quest Bender done')  # shops stay shut until Friendly Faces is finished
    vis = lambda sel: pg.evaluate('s => getComputedStyle(document.querySelector(s)).display !== "none"', sel)
    cmd('give Bender gold 1000')
    npc = lambda id: pg.evaluate('id => window.__osd.info.npcs.find(n => n.id === id)', id)
    go = lambda id: (lambda n: cmd(f"tele Bender {n['x']} {n['y'] + 1}"))(npc(id))
    hide = lambda: pg.evaluate("document.getElementById('guideModal').style.display='none'")
    # ---- farm popup X closes (the reported bug)
    cmd('tele Bender 122 120'); send({'type': 'plot', 'i': 0}); pg.wait_for_selector('#plotModal', state='visible', timeout=5000)
    pg.click('#plotModal .x'); pg.wait_for_timeout(400); assert not vis('#plotModal'), 'plot popup closes on X'
    assert pg.evaluate('window.__osd.plotOpen') is None
    # ---- Fergus: buy, store, plant from storage
    go('farmer'); send({'type': 'npc', 'id': 'farmer'}); pg.wait_for_selector('#npcBody [data-item="trowel"]', timeout=5000); hide()
    assert 'Fergus' in pg.inner_text('#npcBody'); assert pg.locator('#npcBody [data-item="hammer"]').count() == 0, 'no hammer at the farmer'
    send({'type': 'npcBuy', 'npc': 'farmer', 'item': 'trowel', 'qty': 1}); pg.wait_for_timeout(500); send({'type': 'npcBuy', 'npc': 'farmer', 'item': 'seed_potato', 'qty': 10}); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{out}/n1_farmer_shop.png')
    pg.click('#npcBody [data-tab="store"]'); pg.wait_for_timeout(300)
    send({'type': 'npcStore', 'npc': 'farmer', 'dir': 'in', 'item': 'trowel'}); pg.wait_for_timeout(500); send({'type': 'npcStore', 'npc': 'farmer', 'dir': 'in', 'item': 'seed_potato'}); pg.wait_for_timeout(500)
    pg.wait_for_timeout(1200); assert pg.evaluate('window.__osd.me.npcStore.farmer.trowel') == 1 and pg.evaluate('window.__osd.me.npcStore.farmer.seed_potato') == 10
    assert not pg.evaluate('window.__osd.me.inv.some(s=>s&&(s.id==="trowel"||s.id==="seed_potato"))'), 'moved out of the pack'
    pg.screenshot(path=f'{out}/n2_farmer_storage.png'); pg.click('#npcModal .x'); pg.wait_for_timeout(300); assert not vis('#npcModal'), 'npc window closes on X'
    send({'type': 'npcStore', 'npc': 'farmer', 'dir': 'out', 'item': 'trowel'}); pg.wait_for_timeout(800)
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "trowel")')}); pg.wait_for_timeout(500)  # a tool only counts while equipped
    cmd('tele Bender 122 120'); send({'type': 'plot', 'i': 0}); pg.wait_for_selector('#plotBody [data-seed="seed_potato"]', timeout=5000)
    assert '10 seeds' in pg.inner_text('#plotBody'), pg.inner_text('#plotBody'); pg.click('#plotBody [data-seed="seed_potato"]'); pg.wait_for_timeout(800)
    assert pg.evaluate('window.__osd.plots[0].cropHolder.children.length') == 1 and pg.evaluate('window.__osd.me.npcStore.farmer.seed_potato') == 9, 'planted with seeds taken from storage'
    pg.click('#plotModal .x'); print('farmer OK')
    # ---- the other helpers' windows open and close
    for id, tile, word in [('fisher', 'fishing_rod', 'Hillbilly'), ('miner', 'bronze_pickaxe', 'Dwarf'), ('woodcutter', 'bronze_hatchet', 'Elf')]:
        go(id); send({'type': 'npc', 'id': id}); pg.wait_for_selector(f'#npcBody [data-item="{tile}"]', timeout=5000); hide(); assert word in pg.inner_text('#npcBody'); pg.screenshot(path=f'{out}/n3_{id}.png'); pg.click('#npcModal .x'); pg.wait_for_timeout(300); assert not vis('#npcModal')
    # ---- slayer
    go('slayer'); send({'type': 'npc', 'id': 'slayer'}); pg.wait_for_selector('#slayerBody [data-a="get"]', timeout=5000); hide()
    pg.click('#slayerBody [data-a="get"]'); pg.wait_for_selector('#slayerBody [data-a="cancel"]', timeout=5000); hide()
    pg.screenshot(path=f'{out}/n5_slayer.png')
    cmd('slayerpoints Bender 50'); pg.wait_for_timeout(300); send({'type': 'slayer', 'action': 'buy:slayer_ration'}); pg.wait_for_timeout(600)
    assert pg.evaluate('window.__osd.me.inv.some(s=>s&&s.id==="slayer_ration")'); pg.click('#slayerModal .x'); pg.wait_for_timeout(300); assert not vis('#slayerModal')
    pg.keyboard.press('Escape'); print('slayer OK'); print('page errors:', errs); assert not errs; b.close()
print('NPC UI OK')
