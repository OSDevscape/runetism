# 0.78: Parchment & Oxblood light mode on the website/Wiki. Run from the repo root: python3 08-Quality_Assurance/website_theme_test.py
import subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], cwd='/home/claude/OSDevscape-MMORPG'); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox']); errs = []
    pg = b.new_page(viewport={'width': 1100, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard', timeout=20000)
    bg = lambda: pg.evaluate("getComputedStyle(document.body).backgroundColor")
    assert bg() == 'rgb(20, 17, 13)', bg()
    pg.click('#burger'); pg.click('#themebtn'); pg.wait_for_timeout(200)
    assert pg.evaluate("document.documentElement.dataset.theme") == 'parchment' and bg() == 'rgb(242, 232, 213)', bg()
    pg.screenshot(path='/tmp/theme_wiki.png')
    pg.reload(); pg.wait_for_selector('.wcard'); assert pg.evaluate("document.documentElement.dataset.theme") == 'parchment', 'theme is remembered'
    for h in ['#/wiki/quests', '#/wiki/gear', '#/']:
        pg.goto('http://localhost:8090/' + h); pg.wait_for_timeout(800)
    pg.goto('http://localhost:8090/#/wiki/quests'); pg.wait_for_timeout(600)
    col = pg.evaluate("(() => { const e = document.querySelector('#wikimenu button.on, #tabbar a.on, .pills button.on, .tabs a.on'); return e ? getComputedStyle(e).color : null })()"); print('highlight colour', col); assert col in (None, 'rgb(255, 255, 255)'), col
    pg.click('#burger'); pg.click('#themebtn'); pg.wait_for_timeout(200); assert bg() == 'rgb(20, 17, 13)', 'back to dark'
    assert not errs, errs; print('theme ok')
finally: srv.terminate()
