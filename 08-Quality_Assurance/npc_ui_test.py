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
    vis = lambda sel: pg.evaluate('s => getComputedStyle(document.querySelector(s)).display !== "none"', sel)
    cmd('give Bender gold 1000')
    # ---- farm popup X closes (the reported bug)
    cmd('tele Bender 26 24'); send({'type': 'plot', 'i': 0}); pg.wait_for_selector('#plotModal', state='visible', timeout=5000)
    pg.click('#plotModal .x'); pg.wait_for_timeout(400); assert not vis('#plotModal'), 'plot popup closes on X'
    assert pg.evaluate('window.__osd.plotOpen') is None
    # ---- Fergus: buy, store, plant from storage
    cmd('tele Bender 38 23'); pg.screenshot(path=f'{out}/n0_farmer.png'); send({'type': 'npc', 'id': 'farmer'}); pg.wait_for_selector('#npcBody [data-buy="trowel"]', timeout=5000); pg.evaluate("document.getElementById('guideModal').style.display='none'")
    assert 'Fergus' in pg.inner_text('#npcBody'); assert pg.evaluate('!document.querySelector("#npcBody [data-buy=hammer]")'), 'no hammer at the farmer'
    pg.click('#npcBody [data-buy="trowel"]'); pg.wait_for_timeout(500); pg.click('#npcBody [data-buy="seed_potato"][data-q="10"]'); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{out}/n1_farmer_shop.png')
    pg.click('#npcBody [data-tab="store"]'); pg.wait_for_timeout(300)
    pg.click('#npcBody [data-in="trowel"][data-q="0"]'); pg.wait_for_timeout(500); pg.click('#npcBody [data-in="seed_potato"][data-q="0"]'); pg.wait_for_timeout(500)
    assert pg.evaluate('window.__osd.me.npcStore.farmer.trowel') == 1 and pg.evaluate('window.__osd.me.npcStore.farmer.seed_potato') == 10
    assert not pg.evaluate('window.__osd.me.inv.some(s=>s&&(s.id==="trowel"||s.id==="seed_potato"))'), 'moved out of the pack'
    pg.screenshot(path=f'{out}/n2_farmer_storage.png'); pg.click('#npcModal .x'); pg.wait_for_timeout(300); assert not vis('#npcModal'), 'npc window closes on X'
    cmd('tele Bender 26 24'); send({'type': 'plot', 'i': 0}); pg.wait_for_selector('#plotBody [data-seed="seed_potato"]', timeout=5000)
    assert '10 seeds' in pg.inner_text('#plotBody'), pg.inner_text('#plotBody'); pg.click('#plotBody [data-seed="seed_potato"]'); pg.wait_for_timeout(800)
    assert pg.evaluate('window.__osd.plots[0].cropHolder.children.length') == 1 and pg.evaluate('window.__osd.me.npcStore.farmer.seed_potato') == 9, 'planted from storage with stored trowel'
    pg.click('#plotModal .x'); print('farmer OK')
    # ---- fisher + miner windows
    cmd('tele Bender 15 40'); send({'type': 'npc', 'id': 'fisher'}); pg.wait_for_selector('#npcBody [data-buy="fishing_rod"]', timeout=5000); pg.evaluate("document.getElementById('guideModal').style.display='none'"); assert 'Hillbilly' in pg.inner_text('#npcBody'); pg.screenshot(path=f'{out}/n3_fisher.png'); pg.click('#npcModal .x')
    cmd('tele Bender 51 24'); send({'type': 'npc', 'id': 'miner'}); pg.wait_for_selector('#npcBody [data-buy="bronze_pickaxe"]', timeout=5000); pg.evaluate("document.getElementById('guideModal').style.display='none'"); assert 'Dwarf' in pg.inner_text('#npcBody'); pg.screenshot(path=f'{out}/n3b_miner.png'); pg.click('#npcModal .x')
    cmd('tele Bender 18 24'); send({'type': 'npc', 'id': 'woodcutter'}); pg.wait_for_selector('#npcBody [data-buy="bronze_hatchet"]', timeout=5000); pg.evaluate("document.getElementById('guideModal').style.display='none'"); assert 'Elf' in pg.inner_text('#npcBody'); pg.screenshot(path=f'{out}/n3c_elf.png'); pg.click('#npcModal .x'); print('fisher/miner/elf OK')
    # ---- slayer
    cmd('tele Bender 42 49'); pg.screenshot(path=f'{out}/n4_slayer_area.png'); send({'type': 'npc', 'id': 'slayer'}); pg.wait_for_selector('#slayerBody [data-a="get"]', timeout=5000); pg.evaluate("document.getElementById('guideModal').style.display='none'")
    pg.click('#slayerBody [data-a="get"]'); pg.wait_for_selector('#slayerBody [data-a="cancel"]', timeout=5000); pg.evaluate("document.getElementById('guideModal').style.display='none'")
    txt = pg.inner_text('#slayerBody'); assert 'Marsh Skitter' in txt, txt[:200]; pg.screenshot(path=f'{out}/n5_slayer.png')
    cmd('slayerpoints Bender 50'); pg.wait_for_timeout(300); send({'type': 'slayer', 'action': 'buy:slayer_ration'}); pg.wait_for_timeout(600)
    assert pg.evaluate('window.__osd.me.inv.some(s=>s&&s.id==="slayer_ration")'); pg.click('#slayerModal .x'); pg.wait_for_timeout(300); assert not vis('#slayerModal')
    pg.keyboard.press('Escape'); print('slayer OK'); print('page errors:', errs); assert not errs; b.close()
print('NPC UI OK')
