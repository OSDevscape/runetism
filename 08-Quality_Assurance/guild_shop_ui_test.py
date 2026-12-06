"""Adventurers' Guild: job board + Marks shop (Upgrades / Rations / Charms / Tiers); Gold is the old coin. Run against a FRESH save dir."""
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
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(400))
    inv = lambda i: pg.evaluate('i => (window.__osd.me.inv.filter(s => s && s.id === i).reduce((a, s) => a + s.qty, 0))', i)
    cmd('give Bender marks 3000'); cmd('give Bender gold 50'); pg.wait_for_timeout(600)
    assert inv('marks') == 3000 and inv('gold') == 50
    assert pg.evaluate("window.__osd.info.defs.items.gold.name") == 'Gold' and pg.evaluate("window.__osd.info.defs.items.marks.name") == 'Marks'
    n = pg.evaluate('window.__osd.info.npcs.find(x => x.id === "guildmaster")'); cmd(f'tele Bender {n["x"]} {n["y"]+1}'); pg.wait_for_timeout(1500)
    send({'type': 'npc', 'id': 'guildmaster'}); pg.wait_for_selector('#guildModal', state='visible', timeout=25000)
    # first visit opens the guide; close it
    pg.wait_for_timeout(600)
    if pg.is_visible('#guideModal'): pg.evaluate("() => document.querySelector('#guideModal .x').click()")
    txt = pg.inner_text('#guildBody'); assert 'Marks' in txt and 'Daily' in txt and 'Upgrades' in txt and 'Tiers' in txt, txt[:200]
    pg.screenshot(path=f'{out}/guild_board.png')
    pg.click('#guildBody [data-gt="ranks"]'); rt = pg.inner_text('#guildBody'); assert 'Initiation' in rt and 'Transcendence' in rt and 'Recruit' in rt, rt[:300]; assert pg.locator('#guildBody .rkstrip img').count() == 50; pg.screenshot(path=f'{out}/guild_ranks.png')
    pg.click('#guildBody [data-gt="rations"]'); pg.click('#guildBody [data-sa="ration"]'); pg.wait_for_function('window.__osd.guild.shop.ration.tier === 1', timeout=15000)
    assert inv('marks') == 3000 - 200, inv('marks')
    pg.click('#guildBody [data-gt="charms"]'); pg.click('#guildBody [data-sa="charm:c_gold_rush"]'); pg.wait_for_function('window.__osd.guild.shop.charms.active.length === 1', timeout=15000)
    pg.click('#guildBody [data-gt="tiers"]'); pg.click('#guildBody [data-sa="tier:daily"]'); pg.wait_for_function('window.__osd.guild.shop.unlocks[0].tier === 1', timeout=15000)
    pg.click('#guildBody [data-gt="upgrades"]'); pg.click('#guildBody [data-sa="roll:mainhand"]'); pg.wait_for_function('window.__osd.guild.shop.pending', timeout=15000)
    pg.screenshot(path=f'{out}/guild_upgrades.png'); pg.click('#guildBody [data-sa="keep"]'); pg.wait_for_function('window.__osd.guild.shop.slots.find(x => x.slot === "mainhand").mod', timeout=15000)
    pg.click('#guildBody [data-gt="daily"]'); assert pg.locator('#guildBody [data-item="guild_ration"]').count() >= 1, 'reward tile'; pg.evaluate("window.__osd.ws.send(JSON.stringify({type: 'guildShop', action: 'buy:0'}))"); pg.wait_for_function('window.__osd.me.inv.some(s => s && s.id === "guild_ration")', timeout=15000)
    pg.screenshot(path=f'{out}/guild_shop.png')
    print('page errors:', errs); assert not errs
    print('GUILD SHOP UI OK')
