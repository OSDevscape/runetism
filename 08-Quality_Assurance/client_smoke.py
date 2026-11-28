"""Headless-Chrome smoke test of the real web client against a running server.
Usage: python3 client_smoke.py http://localhost:8099 /path/to/screenshot_dir
Requires: playwright (python) and google-chrome. Exits non-zero on console errors or failed assertions.
"""
import sys, time, json
from playwright.sync_api import sync_playwright

url = sys.argv[1]; out = sys.argv[2]
name = 'Smoke' + str(int(time.time()) % 100000)
errors = []

def get(page, expr):
    return page.evaluate(expr)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                          args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    page = b.new_page(viewport={'width': 1280, 'height': 760})
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_selector('#login')
    page.screenshot(path=f'{out}/01_login.png')

    page.fill('#u', name); page.fill('#pw', 'smokepass1'); page.click('#bCreate')
    page.wait_for_function('window.__osd.myId && window.__osd.players.size >= 1', timeout=15000); page.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    page.wait_for_timeout(1500)
    page.screenshot(path=f'{out}/02_town.png')
    assert get(page, 'document.getElementById("login").style.display') == 'none'
    assert get(page, 'window.__osd.nodeMesh.size') > 50, 'nodes built'
    print('logged in as', name, 'zone:', get(page, 'window.__osd.zone'))

    # camera: rotate with right-mouse drag, zoom with wheel
    page.mouse.move(500, 400); page.mouse.down(button='right'); page.mouse.move(700, 330, steps=8); page.mouse.up(button='right')
    page.mouse.wheel(0, -400); page.wait_for_timeout(600)
    page.screenshot(path=f'{out}/03_camera_rotated.png')

    # click-to-move: click ground ahead of the player and verify the server moved us
    before = get(page, 'JSON.stringify([...window.__osd.players.values()][0].view)')
    page.mouse.click(640, 520); page.wait_for_timeout(2500)
    after = get(page, 'JSON.stringify([...window.__osd.players.values()][0].view)')
    assert before != after, 'click-to-move changed position'
    print('moved:', json.loads(before)['x'], json.loads(before)['y'], '->', json.loads(after)['x'], json.loads(after)['y'])

    # panels
    for tab in ['equipment', 'skills', 'combat', 'settings', 'inventory']:
        page.click('#icoCfg' if tab == 'settings' else f'#tabs button[data-t="{tab}"]'); page.wait_for_timeout(150)
        if tab in ('skills', 'settings'): page.screenshot(path=f'{out}/04_{tab}.png')
    assert get(page, 'document.querySelectorAll("#ig .slot").length') == 28

    # equip the dagger via UI click
    page.evaluate('''() => { const s=document.querySelectorAll("#ig .slot"); for (const el of s) { if (el.dataset.id === "bronze_dagger") { el.click(); return; } } }''')
    page.wait_for_timeout(1200)
    assert get(page, 'window.__osd.me.equip.mainhand') == 'bronze_dagger', 'equip via UI'

    # drive the world through the real client: teleport view via server-side? no - walk to a tree using the UI protocol
    tree = get(page, '''() => { const t=[...window.__osd.nodeMesh.entries()].find(([id,n])=>n.def.id==="thorn_tree"); return t[0]; }''')
    page.evaluate(f'''() => window.__osd.ws.send(JSON.stringify({{type:"gather", id:"{tree}"}}))''')
    page.wait_for_function('window.__osd.me.inv.some(s => s && s.id === "logs")', timeout=60000)
    page.wait_for_timeout(800)
    page.screenshot(path=f'{out}/05_woodcutting.png')
    print('chopped logs; woodcutting xp:', get(page, 'window.__osd.me.skills.woodcutting'))

    # open furnace modal via client protocol
    page.evaluate('() => window.__osd.ws.send(JSON.stringify({type:"station", station:"furnace"}))')
    page.wait_for_selector('#craftModal', state='visible', timeout=30000); page.wait_for_timeout(500)
    page.screenshot(path=f'{out}/06_furnace.png')
    page.evaluate('() => window.__osd.ws.send(JSON.stringify({type:"talk"}))')
    page.wait_for_selector('#shopModal', state='visible', timeout=30000); page.wait_for_timeout(500)
    page.screenshot(path=f'{out}/07_shop.png')

    page.keyboard.press('Escape')
    page.keyboard.press('Enter'); page.keyboard.type('hello world'); page.keyboard.press('Enter'); page.wait_for_timeout(900)
    assert 'hello world' in get(page, 'document.getElementById("chatlog").innerText'), 'chat echoed back'
    b.close()

print('console errors:', errors)
sys.exit(1 if errors else 0)
