# 0.26: the Maps page works without a database. Usage (from repo root): python3 08-Quality_Assurance/website_maps_test.py outdir
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/web_out'; os.makedirs(out, exist_ok=True)
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox']); errs = []
        pg = b.new_page(viewport={'width': 1000, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8090/#/maps'); pg.wait_for_selector('#mc_under canvas', timeout=15000); pg.wait_for_timeout(800)
        assert pg.locator('.mapcard').count() == 2
        pg.hover('#mc_under canvas', position={'x': 380, 'y': 380}); print(pg.inner_text('#mc_under .mapinfo'))
        pg.click('#mc_surface .pills button[data-o=mon]'); pg.screenshot(path=f'{out}/web_maps.png', full_page=True)
        assert not errs, errs; print('website maps ok'); b.close()
finally: srv.kill()
