import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1280, 'height': 760}); pg.goto(url)
    pg.fill('#u', 'Tour' + str(int(time.time()) % 100000)); pg.fill('#pw', 'smokepass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{out}/t0_town.png')
    for name, (x, y), wait in [('t1_hills', (47, 20), 16000), ('t2_lake', (24, 47), 22000), ('t3_cellar', (47, 52), 22000)]:
        pg.evaluate(f'window.__osd.ws.send(JSON.stringify({{type:"move", x:{x}, y:{y}}}))')
        pg.wait_for_timeout(wait); pg.screenshot(path=f'{out}/{name}.png')
    b.close()
