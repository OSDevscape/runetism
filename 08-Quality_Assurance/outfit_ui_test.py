"""Skilling outfits: sold by the helper, worn, icons, +% XP tooltip. FRESH save dir."""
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
    cmd('quest Bender done')  # shops stay shut until Friendly Faces is finished
    n = pg.evaluate('window.__osd.info.npcs.find(x=>x.id==="woodcutter")'); cmd(f'tele Bender {n["x"]} {n["y"]+1}')
    cmd('give Bender gold 50000'); cmd('setxp Bender woodcutting 1000000')
    send({'type': 'npc', 'id': 'woodcutter'}); pg.wait_for_selector('#npcBody [data-item="lumberjack_boots"]', timeout=6000)
    pg.screenshot(path=f'{out}/o1_shop.png')
    for suf in ['boots','legs','body','gauntlets','helm']:
        send({'type': 'npcBuy', 'npc': 'woodcutter', 'item': 'lumberjack_' + suf, 'qty': 1}); pg.wait_for_timeout(500)
    pg.keyboard.press('Escape')
    for suf in ['boots','legs','body','gauntlets','helm']:
        i = pg.evaluate('id => window.__osd.me.inv.findIndex(x => x && x.id === id)', 'lumberjack_' + suf); assert i >= 0, suf
        pg.click(f'#ig .slot[data-slot="{i}"]'); pg.wait_for_timeout(450)
    print(pg.evaluate('window.__osd.me.equip'))
    pg.screenshot(path=f'{out}/o2_worn.png')
    pg.mouse.click(1025, 210)
    pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/o3_equip.png')
    print('page errors:', errs); b.close()
