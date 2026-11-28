"""Headless-Chrome test of build 0.8.0 NPC guides. Run against a FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    assert 'Five helpers' in pg.inner_text('#chatlog'), 'welcome hint'
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(350))
    for npc, x, y, chap in [('woodcutter', 18, 25, 'Fletching'), ('miner', 51, 25, 'Runecrafting'), ('farmer', 38, 24, 'Cosmic runes and enchanting'), ('fisher', 15, 39, 'Cooking'), ('slayer', 42, 53, 'Fighting with magic')]:
        cmd(f'tele Bender {x} {y}'); send({'type': 'npc', 'id': npc}); pg.wait_for_selector('#guideModal', state='visible', timeout=8000)
        assert 'Pick one' in pg.inner_text('#guideBody'), npc
        if npc == 'farmer':
            pg.screenshot(path=f'{out}/g1_picker.png')
        pg.click(f'#guideBody .gch:has-text("{chap}")'); pg.wait_for_timeout(200)
        n = 0
        n = pg.evaluate("() => { let n = 0; while (document.getElementById('gNext') && !document.getElementById('gNext').textContent.includes('All done')) { document.getElementById('gNext').click(); n++; } return n; }")
        if npc == 'woodcutter': pg.screenshot(path=f'{out}/g2_page.png')
        pg.click('#gNext'); assert pg.is_visible('.gch'), 'back at chapter list'
        pg.click('#guideBody #gClose'); assert not pg.is_visible('#guideModal')
        print(npc, 'guide ok,', n + 1, 'pages read')
        send({'type': 'stop'}); pg.wait_for_timeout(200)
    # second visit: no auto popup; Guide button re-opens it
    cmd('tele Bender 18 25'); pg.keyboard.press('Escape'); send({'type': 'npc', 'id': 'woodcutter'}); pg.wait_for_selector('#npcModal', state='visible', timeout=8000); pg.wait_for_timeout(500)
    assert not pg.is_visible('#guideModal'), 'no auto guide second time'
    pg.click('#npcBody [data-guide]'); pg.wait_for_selector('#guideModal', state='visible'); print('re-read ok')
    pg.screenshot(path=f'{out}/g3_reread.png')
    print('page errors:', errs); assert not errs
    b.close()
print('GUIDE UI OK')
