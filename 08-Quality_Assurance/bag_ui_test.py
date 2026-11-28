"""Skilling bags: open from the pack, move items, Bram's Bags tab. Run against a FRESH save dir."""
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
    n = pg.evaluate('window.__osd.info.npcs.find(x=>x.id==="guildmaster")'); cmd(f'tele Bender {n["x"]} {n["y"]+1}')
    send({'type': 'npc', 'id': 'guildmaster'}); pg.wait_for_selector('#guildBody [data-gt="bags"]', timeout=8000)
    pg.evaluate("document.querySelector('#guildBody [data-gt=\"bags\"]').click()"); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/b1_guild.png')
    assert pg.evaluate("document.querySelector('#guildBody [data-sa=\"bag:log_bag\"]').disabled"), 'too poor to buy'
    pg.evaluate("() => { window.__osd.guild = null; for (const id of ['guildModal','npcModal','guideModal']) document.getElementById(id).style.display = 'none'; }"); cmd('give Bender log_bag'); cmd('give Bender logs 6'); cmd('give Bender oak_logs 3')
    i = pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "log_bag")'); pg.click(f'#ig .slot[data-slot="{i}"]'); pg.wait_for_selector('#bagModal .slot', timeout=6000)
    pg.screenshot(path=f'{out}/b2_open.png')
    pg.click('#bagIn'); pg.wait_for_timeout(700)
    print('bag items', pg.evaluate('window.__osd.bag.slots.filter(Boolean)'), 'pack', pg.evaluate('window.__osd.me.inv.filter(Boolean).map(s=>s.id)'))
    pg.screenshot(path=f'{out}/b3_filled.png')
    assert len(pg.evaluate('window.__osd.bag.slots.filter(Boolean)')) == 9, 'only the 9 logs went in'; pg.click('#bagModal .slot[data-side="out"][data-i="0"]'); pg.wait_for_timeout(600)
    print('after take', pg.evaluate('window.__osd.me.inv.filter(Boolean).map(s=>s.id)'))
    print('page errors:', errs); b.close()
