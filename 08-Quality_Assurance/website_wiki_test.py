# 0.28: the Wiki page (items + monsters) renders for every entry without a database. Run from the repo root: python3 08-Quality_Assurance/website_wiki_test.py
import subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], cwd='/home/claude/OSDevscape-MMORPG'); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); errs=[]
    pg = b.new_page(viewport={'width':1100,'height':900}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard', timeout=20000); pg.screenshot(path='/tmp/w1.png')
    pg.fill('#wq','sword'); pg.wait_for_timeout(300); print(pg.locator('.wcard').count(),'sword results')
    # category filter: every category is non-empty, runes + staffs are in 'Runes & staffs', tools are not weapons
    pg.fill('#wq',''); cats = pg.evaluate("[...document.querySelectorAll('#wc option')].map(o => o.value)"); tot = 0
    for c in cats[1:]:
        pg.select_option('#wc', c); pg.wait_for_timeout(150); n = pg.locator('.wcard').count(); assert n > 0, c; tot += n
    pg.select_option('#wc', 'rune'); pg.wait_for_timeout(150); hrefs = pg.evaluate("[...document.querySelectorAll('.wcard')].map(a => a.getAttribute('href'))")
    for need in ['air_rune', 'rune_essence', 'staff_air', 'battlestaff_fire', 'staff_wrath', 'orb_air_1', 'staffpole_1']: assert '#/wiki/item/' + need in hrefs, need
    assert '#/wiki/item/bronze_pickaxe' not in hrefs
    pg.select_option('#wc', 'tool'); pg.wait_for_timeout(150); assert '#/wiki/item/bronze_pickaxe' in pg.evaluate("[...document.querySelectorAll('.wcard')].map(a => a.getAttribute('href'))")
    pg.select_option('#wc', 'weapon'); pg.wait_for_timeout(150); assert '#/wiki/item/bronze_pickaxe' not in pg.evaluate("[...document.querySelectorAll('.wcard')].map(a => a.getAttribute('href'))")
    pg.select_option('#wc', 'all'); pg.wait_for_timeout(150)
    # gear charts: weapons and armour from level 1 to the best, per style
    pg.click('#wikiburger'); pg.click('[data-wt=gear]'); pg.wait_for_selector('.gchart'); t = pg.inner_text('#app')
    assert 'Bronze sword' in t and 'Aether sword' in t and 'Level 1' in t and 'Level 90' in t and 'from level 1' in t, t[:300]
    rows = pg.locator('.grow').count(); assert rows == 21, rows
    pg.click('[data-gs=ranged]'); pg.wait_for_timeout(200); t = pg.inner_text('#app'); assert 'Thornwood shortbow' in t and 'Dawnbirch longbow' in t and 'Bronze sword' not in t and 'Range' in t
    pg.click('[data-gs=magic]'); pg.wait_for_timeout(200); t = pg.inner_text('#app'); assert 'Gale staff' in t; assert pg.locator('.grow').count() >= 20
    pg.click('[data-gk=armour]'); pg.wait_for_timeout(200); assert pg.locator('.gset').count() == 10, pg.locator('.gset').count(); t = pg.inner_text('#app'); assert 'Set defence' in t and 'Linen' in t and 'Level 90' in t and 'Magic attack' in t
    pg.click('[data-gs=melee]'); pg.wait_for_timeout(200); assert pg.locator('.gset').count() == 10 and pg.locator('.gset').first.locator('.gpc').count() == 6 and 'Levels 1-5' in pg.inner_text('.gset >> nth=0') and 'Bronze' in pg.inner_text('.gset >> nth=0'), pg.inner_text('.gset >> nth=0'); assert 'shield' in pg.inner_text('#app').lower()
    pg.locator('.gpc').first.click(); pg.wait_for_function("location.hash.startsWith('#/wiki/item/')"); pg.go_back(); pg.wait_for_selector('.gchart', timeout=5000); pg.click('#wikiburger'); pg.click('[data-wt=items]'); pg.wait_for_selector('.wcard')
    pg.goto('http://localhost:8090/#/wiki/item/ruby_ring'); pg.wait_for_selector('.whead'); pg.wait_for_timeout(300); print(pg.locator('details[open]').count(),'open details'); pg.screenshot(path='/tmp/w2.png', full_page=True)
    pg.goto('http://localhost:8090/#/wiki/item/bone'); pg.wait_for_selector('.whead'); pg.locator('details summary').first.click(); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/w2b.png', full_page=True)
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard'); pg.click('#wikiburger'); pg.click('[data-wt=monsters]'); pg.wait_for_timeout(2500); pg.screenshot(path='/tmp/w3.png')
    pg.goto('http://localhost:8090/#/wiki/monster/cellar_gnawer'); pg.wait_for_selector('.whead'); pg.wait_for_timeout(500)
    for s in pg.locator('details summary').all(): s.click()
    pg.wait_for_timeout(200); pg.screenshot(path='/tmp/w4.png', full_page=True)
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard'); pg.click('#wikiburger'); pg.click('[data-wt=npcs]'); pg.wait_for_timeout(1500); print(pg.locator('.wcard').count(), 'npcs'); pg.screenshot(path='/tmp/w5.png')
    pg.click('#wikiburger'); assert 'Quests (59)' in pg.inner_text('#wikimenu'); pg.click('[data-wt=quests]'); pg.wait_for_timeout(300); assert 'Friendly Faces' in pg.inner_text('#app') and 'Brokk the Mining Dwarf' in pg.inner_text('#app') and pg.locator('.qgh').count() == 15
    assert pg.locator('.qwrow').count() == 59 and pg.locator('.qwrow .qno').count() == 59 and pg.locator('.qwrow .qok').count() == 0
    pg.click('.qwrow >> nth=0'); pg.wait_for_selector('#questsheet'); t = pg.inner_text('#questsheet'); assert 'Marla' in t and 'Easy' in t and 'Meet Zephyr' in t and 'Not completed' in t and 'Completed on' not in t; pg.click('#questsheet .shx'); pg.wait_for_timeout(400)
    pg.click('.qwrow >> nth=2'); pg.wait_for_selector('#questsheet'); t = pg.inner_text('#questsheet'); assert 'Brokk' in t and 'Ironvow pins' in t, t; pg.keyboard.press('Escape'); pg.evaluate("document.getElementById('questsheet') && document.getElementById('questsheet').remove()")
    pg.click('.qwrow >> nth=1'); pg.wait_for_selector('#questsheet'); t = pg.inner_text('#questsheet'); assert 'Tools of the Trade' in t and 'Needs the quest Friendly Faces' in t and 'Give Elowen 1 Logs' in t and 'Give Ember 1 Ash' in t and 'Medium' in t, t; pg.click('#questsheet .shx'); pg.wait_for_timeout(400)
    pg.evaluate("window.__wikiHook.mine = async () => [{id:'friendly_faces',state:2,met:14,total:14,who:['Zephyr the Rune Mage'],done_at:'2026-11-20T12:00:00.000Z'}]")
    pg.evaluate("import('./wiki.js?v=26').then(m => m.wikiPage(document.getElementById('app'), []))"); pg.wait_for_selector('.qwrow .qok', timeout=5000)
    pg.click('.qwrow'); pg.wait_for_selector('#questsheet'); t = pg.inner_text('#questsheet'); assert 'Completed on' in t and '2026' in t and '☑ Meet Zephyr' in t, t; pg.click('#questsheet .shx'); pg.wait_for_timeout(400)
    pg.click('#wikiburger'); pg.click('[data-wt=cards]'); pg.wait_for_selector('.tcgpk'); assert pg.locator('.tcgpi').count() == 8 and pg.locator('.tcgsets span').count() > 30 and 'never common' in pg.inner_text('#app') and 'Every 25 XP' in pg.inner_text('#app') and 'Sell Single' in pg.inner_text('#app') and 'Sell Bulk' in pg.inner_text('#app') and 'again and again' in pg.inner_text('#app') and 'Woodcutting' in pg.inner_text('#app') and 'cog' in pg.inner_text('#app'), 'cards wiki page'
    pg.click('#wikiburger'); pg.click('[data-wt=pets]'); pg.wait_for_selector('[data-pp]'); n = pg.locator('[data-pp]').count(); assert n == 12, n; pg.click('[data-pt=monsters]'); pg.wait_for_function('document.querySelectorAll("[data-pp]").length == 30'); pg.click('[data-pt=skilling]'); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/w6.png'); pg.click('[data-pt=monsters]'); pg.click('[data-pt=skilling]'); print('pets ok', n)
    pg.goto('http://localhost:8090/#/wiki/npc/mage'); pg.wait_for_selector('.whead'); pg.wait_for_timeout(500)
    for s_ in pg.locator('details summary').all(): s_.click()
    pg.wait_for_timeout(200); pg.screenshot(path='/tmp/w6.png', full_page=True)
    # every item and monster page renders without error
    bad = pg.evaluate("""async () => { const W = await (await fetch('data/wiki.json')).json(); const bad = []; const { wikiPage } = await import('./wiki.js?v=4'); const app = document.getElementById('app');
      for (const i of W.items) { await wikiPage(app, ['item', i.id]); if (!app.querySelector('.whead')) bad.push(i.id); }
      for (const m of W.monsters) { await wikiPage(app, ['monster', m.id]); if (!app.querySelector('.whead')) bad.push(m.id); }
      for (const n of W.npcs) { await wikiPage(app, ['npc', n.id]); if (!app.querySelector('.whead') || !n.lore || app.querySelectorAll('.lore').length < 4) bad.push(n.id); } return bad; }""")
    print('bad pages', bad[:5], len(bad)); print('errors', errs[:5]); b.close()
finally: srv.terminate()
