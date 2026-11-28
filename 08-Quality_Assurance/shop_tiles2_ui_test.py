"""Guild shop, bags tab and Slayer rewards use tiles; Skills tab uses profile tiles. FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(450))
    hide = lambda: pg.evaluate("() => { document.getElementById('guideModal').style.display = 'none'; }")
    # skills tab
    pg.evaluate("document.querySelector('#tabs button[data-tab=\"skills\"], #tabs button:nth-child(3)').click()"); pg.wait_for_timeout(500)
    print('skill tiles', pg.evaluate("document.querySelectorAll('#skg .skt').length")); pg.screenshot(path=f'{out}/k1_skills.png')
    # guild master
    n = pg.evaluate('window.__osd.info.npcs.find(x=>x.id==="guildmaster")'); cmd(f'tele Bender {n["x"]} {n["y"]+1}'); cmd('give Bender marks 500')
    send({'type': 'npc', 'id': 'guildmaster'}); pg.wait_for_selector('#guildBody .shoptile', timeout=8000); hide()
    pg.click('#guildBody .shoptile >> nth=0'); pg.wait_for_selector('#itemModal [data-ib]', timeout=4000); pg.screenshot(path=f'{out}/k2_guild.png')
    pg.click('#itemModal .x'); pg.evaluate("document.querySelector('#guildBody [data-gt=\"bags\"]').click()"); pg.wait_for_timeout(400)
    pg.click('#guildBody .shoptile >> nth=0'); pg.wait_for_selector('#itemModal', timeout=4000); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/k3_bag.png')
    assert pg.evaluate("document.querySelector('#itemModal [data-ib]').disabled"), 'too poor for a legendary bag'
    # slayer
    s = pg.evaluate('window.__osd.info.npcs.find(x=>x.role==="slayer")'); pg.evaluate("() => { window.__osd.guild = null; document.getElementById('itemModal').style.display='none'; document.getElementById('guildModal').style.display='none'; }")
    cmd(f'tele Bender {s["x"]} {s["y"]+1}'); send({'type': 'npc', 'id': s['id']}); pg.wait_for_selector('#slayerBody', timeout=8000); pg.wait_for_timeout(500); hide()
    pg.evaluate("document.querySelector('#slayerBody [data-st=\"job\"]').click()"); pg.wait_for_timeout(300)
    print('slayer tiles', pg.evaluate("document.querySelectorAll('#slayerBody .shoptile').length")); pg.screenshot(path=f'{out}/k4_slayer.png')
    print('page errors:', errs); b.close()
