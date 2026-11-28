import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
sfx = str(int(time.time()) % 100000)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pages = []
    for n in ('Aria', 'Brom'):
        pg = b.new_page(viewport={'width': 1280, 'height': 760}); pg.goto(url)
        pg.fill('#u', n + sfx); pg.fill('#pw', 'smokepass1'); pg.click('#bCreate')
        pg.wait_for_function('window.__osd.myId', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pages.append(pg)
    a, c = pages
    a.wait_for_function('window.__osd.players.size === 2', timeout=10000)
    mon = a.evaluate('[...window.__osd.monsters.values()].find(m => m.def.id === "marsh_skitter").id')
    for pg in pages: pg.evaluate(f'window.__osd.ws.send(JSON.stringify({{type:"attack", id:"{mon}"}}))')
    a.wait_for_timeout(9000)
    a.screenshot(path=f'{out}/08_two_players_combat.png'); c.screenshot(path=f'{out}/09_second_client.png')
    print('players seen by A:', a.evaluate('window.__osd.players.size'), 'by B:', c.evaluate('window.__osd.players.size'))
    b.close()
