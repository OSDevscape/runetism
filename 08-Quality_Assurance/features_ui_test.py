"""Headless-Chrome test of build 0.5.0 features through the real UI: PIN storage chest (+slot upgrade), community chest,
farm plot planting, firemaking, cooking. Uses the admin account Bender to hand itself starting items. Run on a FRESH save dir."""
import sys, time, json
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
    inv = lambda: pg.evaluate('window.__osd.me.inv.filter(Boolean).reduce((a,s)=>{a[s.id]=(a[s.id]||0)+s.qty;return a},{})')
    assert pg.evaluate('window.__osd.me.inv.some(s=>s&&s.id==="tinderbox")'), 'tinderbox in start kit'
    for l in ['give Bender gold 3000', 'give Bender trowel', 'give Bender watering_can', 'give Bender seed_potato 3', 'give Bender raw_boar_meat', 'give Bender raw_sardine', 'give Bender logs 2', 'give Bender copper_ore']: cmd(l)
    cmd('setlevel Bender cooking 40'); pg.wait_for_timeout(600)

    # ---- personal chest: set PIN, deposit, upgrade
    cmd('tele Bender 126 132'); send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_selector('#pinA', timeout=5000)
    pg.screenshot(path=f'{out}/f1_setpin.png')
    pg.fill('#pinA', '4821'); pg.fill('#pinB', '1111'); pg.click('#pinGo'); assert 'do not match' in pg.inner_text('#pinErr')
    pg.fill('#pinB', '4821'); pg.click('#pinGo'); pg.wait_for_selector('#cgrid', timeout=5000)
    assert '0 / 300 slots' in pg.inner_text('#chestBody'), pg.inner_text('#chestBody')[:80]
    pg.click('#chestBody .cqty [data-q="0"]'); pg.click('.cgrid.pack .slot[data-i="0"]'); pg.wait_for_timeout(500)
    pg.click('.cgrid.pack .slot[data-i="1"]'); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{out}/f2_chest_open.png')
    assert '2 / 300 slots' in pg.inner_text('#chestBody'), pg.inner_text('#chestBody')[:90]
    pg.click('#chestBuy'); pg.wait_for_timeout(500); assert '/ 308 slots' in pg.inner_text('#chestBody'), 'upgrade bought'
    assert '750 Gold' in pg.inner_text('#chestBody'), 'next upgrade costs more: ' + pg.inner_text('#chestBody')[:160]
    pg.click('#cgrid .slot[data-i="0"]'); pg.wait_for_timeout(400)   # withdraw
    pg.click('#chestModal .x'); pg.wait_for_timeout(300); assert pg.evaluate('window.__osd.chest') is None
    send({'type': 'chest', 'kind': 'personal'}); pg.wait_for_selector('#cgrid', timeout=5000); print('personal chest reopens without a PIN (asked once per login)')
    assert pg.evaluate('!document.getElementById("pinA")')
    print('personal chest OK')

    # ---- community chest
    pg.click('#chestModal .x'); cmd('tele Bender 130 132'); send({'type': 'chest', 'kind': 'community'}); pg.wait_for_selector('#cgrid'); pg.wait_for_timeout(300)
    assert '/ 250 slots' in pg.inner_text('#chestBody') and pg.evaluate('!document.getElementById("chestBuy")'), 'community: 250 slots, no upgrade button'
    pg.screenshot(path=f'{out}/f3_community.png'); pg.click('#chestModal .x')

    # ---- farm plot
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "trowel")')}); pg.wait_for_timeout(400)  # tools only work while equipped
    cmd('tele Bender 122 120'); send({'type': 'plot', 'i': 0}); pg.wait_for_selector('#plotBody [data-seed]', timeout=5000)
    pg.screenshot(path=f'{out}/f4_plot_menu.png'); pg.click('#plotBody [data-seed="seed_potato"]'); pg.wait_for_timeout(900)
    assert pg.evaluate('window.__osd.plots[0].cropHolder.children.length') == 1, 'crop mesh shown'
    assert 'Ripens in' in pg.inner_text('#plotBody'); send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "watering_can")')}); pg.wait_for_timeout(400); pg.click('#plotWater'); pg.wait_for_timeout(500); assert '(watered)' in pg.inner_text('#plotBody')
    pg.click('#plotModal .x'); send({'type': 'plot', 'i': 8}); pg.wait_for_selector('#plotBuyB', timeout=5000); assert 'Unlock' in pg.inner_text('#plotBody') or 'locked' in pg.inner_text('#plotBody')
    pg.click('#plotModal .x'); print('farm OK')

    # ---- firemaking + cooking
    cmd('tele Bender 126 126'); pg.wait_for_timeout(300)
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "tinderbox")')}); pg.wait_for_timeout(400)  # tools only work while equipped
    slot = pg.evaluate('window.__osd.me.inv.findIndex(s=>s&&s.id==="logs")'); pg.click(f'#panel .slot[data-slot="{slot}"]') if pg.evaluate('document.querySelector("#panel .slot")') else None
    if not pg.evaluate('window.__osd.fires.size'): send({'type': 'light', 'slot': slot})
    pg.wait_for_function('window.__osd.fires.size === 1', timeout=8000); pg.wait_for_timeout(500)
    assert pg.evaluate('window.__osd.me.skills.firemaking') >= 40
    fid = pg.evaluate('[...window.__osd.fires.keys()][0]'); send({'type': 'useFire', 'id': fid}); pg.wait_for_selector('#craftBody .recipe', timeout=5000)
    assert 'Cooking' in pg.inner_text('#craftBody'); pg.screenshot(path=f'{out}/f5_fire_cooking.png')
    send({'type': 'craft', 'recipe': 'grill_sardine', 'count': 1}); pg.wait_for_timeout(2500)
    i = inv(); assert i.get('cooked_sardine', 0) + i.get('burnt_food', 0) == 1, i
    cmd('give Bender mirepotato 2'); send({'type': 'craft', 'recipe': 'cook_mash', 'count': 1}); pg.wait_for_timeout(2500); assert inv().get('mirepotato_mash') == 1, inv()
    pg.screenshot(path=f'{out}/f6_after.png'); print('fire + cooking OK', inv())
    print('page errors:', errs); assert not errs; b.close()
print('FEATURES UI OK')
