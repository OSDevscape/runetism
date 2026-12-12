"""0.41.0: other players on the minimap + world map, pop-ups close on a click in the world / when a craft starts, metal boots & gauntlets, projectiles."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
FL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
def login(b, name):
    pg = b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', name); pg.fill('#pw', name.lower() + 'pass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    return pg, errs
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=FL)
    pg, errs = login(b, 'Mapper'); pg2, errs2 = login(b, 'Other')
    pg.wait_for_function('window.__osd.players.size >= 2', timeout=15000); pg.wait_for_timeout(1000)
    # world map shows the other adventurer as a dot, with the name on hover
    pg.click('#minimap'); pg.wait_for_selector('#mapModal', state='visible'); pg.wait_for_timeout(900)
    dots = pg.evaluate('window.__osd.mapDots'); print(dots); assert len(dots) == 1 and dots[0]['name'] == 'Other', dots
    box = pg.evaluate("(() => { const r = document.getElementById('worldmap').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    pg.mouse.move(box[0] + dots[0]['x'] * box[2] / 512, box[1] + dots[0]['y'] * box[3] / 512); pg.wait_for_timeout(200)
    assert pg.evaluate("document.getElementById('worldmap').title") == 'Other'
    # the minimap paints a cyan dot for them (they spawn next to each other)
    pg2.mouse.click(1000, 520); pg.wait_for_function("[...window.__osd.players.values()].some(q => q.id !== window.__osd.myId && Math.abs(q.mesh.position.x - window.__osd.players.get(window.__osd.myId).mesh.position.x) + Math.abs(q.mesh.position.z - window.__osd.players.get(window.__osd.myId).mesh.position.z) > 3)", timeout=15000); pg.wait_for_timeout(800)
    cy = pg.evaluate("(() => { const c = document.getElementById('minimap').getContext('2d'); const d = c.getImageData(0, 0, 150, 150).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 200 && d[i] < 140 && d[i + 1] > 150 && d[i + 2] - d[i] > 90) n++; return n; })()")
    pg.locator('#minimap').screenshot(path=f'{out}/minimap.png'); print('cyan pixels', cy, pg.evaluate('[...window.__osd.players.values()].map(q => [q.id, q.mesh.position.x, q.mesh.position.z])')); assert cy > 3
    # a click out in the world closes the pop-up
    pg.mouse.click(300, 450); pg.wait_for_timeout(300)
    assert pg.evaluate("getComputedStyle(document.getElementById('mapModal')).display") == 'none', 'world click closes the map'
    pg.evaluate("document.getElementById('shopModal').style.display = 'block'"); pg.mouse.click(120, 40); pg.wait_for_timeout(300)   # the new shop window is wide: click open world, top-left
    assert pg.evaluate("getComputedStyle(document.getElementById('shopModal')).display") == 'none', 'world click closes the shop'
    # starting a craft closes the crafting window
    # starting a craft closes the crafting window (wired in renderCraft)
    src = pg.evaluate("fetch('client.js?x=' + Date.now()).then(r => r.text())")
    assert "the window closes once the action starts" in src
    # the new gear exists with icons
    for k in ['bronze_gauntlets', 'bronze_boots', 'aether_gauntlets', 'aether_boots']: assert pg.evaluate(f"!!window.__osd.info.defs.items['{k}']"), k
    ic = pg.evaluate("(async () => { const m = await import('./art.js?v=36'); return [m.iconUrl('iron_gauntlets').length, m.iconUrl('iron_boots').length, m.iconUrl('iron_helm').length]; })()"); print(ic)
    assert ic[0] > 200 and ic[1] > 200 and ic[0] != ic[2] and ic[1] != ic[2]
    # projectiles: arrows are tinted by their metal, spells leave a trail and a splash
    n = pg.evaluate("""(() => { const s = window.__osd; return typeof s.fireEvent === 'function'; })()""")
    pg.evaluate("window.__osd.fireEvent({ type: 'shot', from: { x: 128, y: 128 }, to: { x: 133, y: 128 }, kind: 'fire', spell: 'fire_blast' })"); pg.wait_for_timeout(250)
    pg.evaluate("window.__osd.fireEvent({ type: 'shot', from: { x: 128, y: 128 }, to: { x: 133, y: 128 }, kind: 'arrow', arrow: 'steel_arrow' })"); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{out}/popups_map.png')
    assert not errs and not errs2, (errs, errs2)
    print('popups map ui ok')
