"""Marla shop: pack items she buys, price, amount up/down, Sell. Run against a FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
def dnd(pg, src, dst):  # synthetic HTML5 drag & drop (real mouse drags are flaky under software rendering)
    pg.evaluate('''([s, d]) => { const a = document.querySelector(s), z = document.querySelector(d), dt = new DataTransfer();
      a.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })); z.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
      z.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }''', [src, dst])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(400))
    nodes = pg.evaluate('window.__osd.info.nodes')
    spots = [n for n in nodes if n['def'].endswith('_spot')]; print(len(spots), 'spots'); assert spots
    n = [x for x in spots if x['def'] == 'trout_spot'][0]; print(n)
    info = pg.evaluate('window.__osd.info.defs.nodes[%r]' % n['def'])
    # stand on a walkable tile beside the spot
    cmd('give Bender fishing_rod'); cmd('setxp Bender fishing 100000')
    i = pg.evaluate('window.__osd.me.inv.findIndex(x => x && x.id === "fishing_rod")'); pg.click(f'#ig .slot[data-slot="{i}"]'); pg.wait_for_function('window.__osd.me.equip.mainhand === "fishing_rod"', timeout=8000)
    
    for dx, dy in [(1,0),(-1,0),(0,1),(0,-1)]:
        cmd(f'tele Bender {n["x"]+dx} {n["y"]+dy}'); pg.wait_for_timeout(600)
        me = pg.evaluate('(() => { const p = [...window.__osd.players.values()].find(e => e.id === window.__osd.myId); return p ? [Math.round(p.fx), Math.round(p.fz)] : null })()')
        if me == [n['x']+dx, n['y']+dy]: break
    send({'type': 'gather', 'id': n['id']}); pg.wait_for_timeout(4000)
    pg.screenshot(path=f'{out}/f1_fishing.png'); pg.wait_for_timeout(1500); pg.screenshot(path=f'{out}/f2_fishing.png')
    print('page errors:', errs); b.close()
