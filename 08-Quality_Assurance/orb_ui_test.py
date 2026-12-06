"""Staff crafting UI: Orbs tab in the Magic panel, charging an orb from the pack, icons. Run against a FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); const g = document.getElementById('guideModal'); if (g) g.style.display = 'none'; }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(900))
    pg.wait_for_timeout(1500)
    for l in ['give Bender orb_u_1', 'give Bender air_rune 8', 'give Bender sand 5', 'give Bender molten_glass 5', 'give Bender staffpole_1', 'give Bender orb_fire_3', 'give Bender orb_water_5']: cmd(l)
    pg.evaluate("document.querySelector('#tabs [data-t=magic]').click()"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-mt=charge]').click()"); pg.wait_for_timeout(300); t = pg.inner_text('#panel'); assert 'Charge Air Orb' in t, t[:200]
    pg.screenshot(path=f'{out}/orb_tab.png')
    pg.evaluate("document.querySelector('button[data-sp=charge_air]').click()"); pg.wait_for_timeout(500)
    i = pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "orb_u_1")'); pg.click(f'#ig .slot[data-slot="{i}"]'); pg.wait_for_timeout(900)
    ids = pg.evaluate('window.__osd.me.inv.filter(Boolean).map(s => s.id)'); print(ids); assert 'orb_air_1' in ids and 'orb_u_1' not in ids
    pg.evaluate("document.querySelector('#tabs [data-t=inventory]').click()"); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/orb_pack.png')
    print('page errors:', errs); b.close()
