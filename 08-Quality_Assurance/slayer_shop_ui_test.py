"""Build 0.12.0: Slayer Master shop (upgrades, rations, boons, unlocks) through the real UI. Fresh save dir; admin 'Bender'."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    vex = pg.evaluate("(() => { const n = window.__osd.info.props.find(q => q.npcId === 'slayer'); return n })()")
    send({'type': 'admin', 'line': f"tele Bender {vex['x']} {vex['y'] + 1}"}); send({'type': 'admin', 'line': 'slayerpoints Bender 3000'}); pg.wait_for_timeout(1000)
    send({'type': 'npc', 'id': 'slayer'}); pg.wait_for_selector('#slayerBody [data-st]', timeout=10000)
    pg.evaluate("() => { const g = document.getElementById('guideModal'); if (g) g.style.display = 'none'; }")
    tab = lambda k: (pg.evaluate("k => document.querySelector(`#slayerBody [data-st=${k}]`).click()", k), pg.wait_for_timeout(250))
    clickA = lambda a: (pg.evaluate("a => document.querySelector(`#slayerBody [data-a=\"${a}\"]`).click()", a), pg.wait_for_timeout(500))
    tab('job'); pg.click('#slayerBody [data-a="get"]'); pg.wait_for_timeout(600); assert 'Kill' in pg.inner_text('#slayerBody')
    tab('boons'); clickA('boon:heavy_hands'); assert 'Active' in pg.inner_text('#slayerBody'); pg.screenshot(path=f'{out}/s1_boons.png')
    tab('rations'); clickA('ration'); assert '+1' in pg.inner_text('#slayerBody'); pg.screenshot(path=f'{out}/s2_rations.png')
    tab('unlocks'); clickA('unlock:marsh_skitter'); assert '★' in pg.inner_text('#slayerBody'); pg.screenshot(path=f'{out}/s3_unlocks.png')
    tab('upgrades'); clickA('roll:mainhand'); txt = pg.inner_text('#slayerBody'); assert 'New roll for Weapon' in txt, txt[:300]; pg.screenshot(path=f'{out}/s4_roll.png')
    clickA('keep'); assert pg.evaluate("window.__osd.slayer.slots.find(s => s.slot === 'mainhand').mod !== null"); pg.screenshot(path=f'{out}/s5_kept.png')
    pg.evaluate("document.querySelector('#slayerBody details').open = true"); pg.wait_for_timeout(200); assert 'Keen Edge' in pg.inner_text('#slayerBody'); pg.screenshot(path=f'{out}/s6_list.png')
    print(errs); assert not errs; b.close()
print('SLAYER SHOP UI OK')
