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
    pg.goto('http://localhost:8090/#/wiki/item/ruby_ring'); pg.wait_for_selector('.whead'); pg.wait_for_timeout(300); print(pg.locator('details[open]').count(),'open details'); pg.screenshot(path='/tmp/w2.png', full_page=True)
    pg.goto('http://localhost:8090/#/wiki/item/bone'); pg.wait_for_selector('.whead'); pg.locator('details summary').first.click(); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/w2b.png', full_page=True)
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard'); pg.click('[data-t=monsters]'); pg.wait_for_timeout(2500); pg.screenshot(path='/tmp/w3.png')
    pg.goto('http://localhost:8090/#/wiki/monster/cellar_gnawer'); pg.wait_for_selector('.whead'); pg.wait_for_timeout(500)
    for s in pg.locator('details summary').all(): s.click()
    pg.wait_for_timeout(200); pg.screenshot(path='/tmp/w4.png', full_page=True)
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard'); pg.click('[data-t=npcs]'); pg.wait_for_timeout(1500); print(pg.locator('.wcard').count(), 'npcs'); pg.screenshot(path='/tmp/w5.png')
    pg.click('[data-t=pets]'); pg.wait_for_selector('[data-pp]'); n = pg.locator('[data-pp]').count(); assert n == 12, n; pg.click('[data-pt=monsters]'); pg.wait_for_function('document.querySelectorAll("[data-pp]").length == 24'); pg.click('[data-pt=skilling]'); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/w6.png'); pg.click('[data-pt=monsters]'); pg.click('[data-pt=skilling]'); print('pets ok', n)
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
