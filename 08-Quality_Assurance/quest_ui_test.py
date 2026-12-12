"""Friendly Faces quest end to end. Run against a FRESH save dir."""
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
    pg.wait_for_timeout(1500); cmd('give Bender quiver_1'); cmd('give Bender bronze_arrow 25')
    print('inv', pg.evaluate('window.__osd.me.inv.filter(Boolean).map(s=>s.id+":"+s.qty)'))
    pg.wait_for_timeout(1500)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(500))
    shop = {'x': 124, 'y': 130}
    cmd(f"tele Bender {shop['x']} {shop['y'] + 1}")
    send({'type': 'talk'}); pg.wait_for_selector('#questModal', timeout=8000); pg.wait_for_selector('#qGo')
    t = pg.inner_text('#questBody'); print(t[:200].replace('\n', ' | ')); assert 'Not started' in t and 'Zephyr' in t
    pg.evaluate("document.getElementById('questModal').style.display='none'"); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/quest0.png', clip={'x':400,'y':150,'width':400,'height':350}); pg.evaluate("document.getElementById('questModal').style.display='block'")
    pg.click('#qGo'); pg.wait_for_timeout(700); assert 'In progress' in pg.inner_text('#questBody')
    pg.evaluate("document.getElementById('questModal').style.display='none'"); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/quest1.png', clip={'x':400,'y':150,'width':400,'height':350}); pg.evaluate("document.getElementById('questModal').style.display='block'")
    # shops are closed: selling does nothing
    npcs = pg.evaluate('window.__osd.info.npcs.map(n => [n.id, n.x, n.y])')
    for id, x, y in npcs:
        cmd(f'tele Bender {x} {y + 1}'); send({'type': 'npc', 'id': id}); pg.wait_for_timeout(1200)
        pg.evaluate("for (const id of ['guideModal','npcModal','guildModal','slayerModal','stylistModal']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }")
    q = pg.evaluate('window.__osd.me.quests[0]'); print(q); assert q['ready'] and len(q['met']) == 14
    cmd(f"tele Bender {shop['x']} {shop['y'] + 1}"); send({'type': 'talk'}); pg.wait_for_timeout(1200)
    pg.evaluate("document.getElementById('questModal').style.display='none'"); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/quest2.png', clip={'x':400,'y':150,'width':400,'height':350}); pg.evaluate("document.getElementById('questModal').style.display='block'")
    assert 'Ready' in pg.inner_text('#questBody'); pg.click('#qGo'); pg.wait_for_timeout(900)
    t = pg.inner_text('#questBody'); assert 'Complete' in t, t
    assert pg.evaluate('window.__osd.me.quests[0].qp') == 2
    pg.evaluate("document.getElementById('questModal').style.display='none'"); cmd(f"tele Bender {shop['x']} {shop['y'] + 1}"); send({'type': 'talk'}); pg.wait_for_selector('#shopQuests', timeout=8000); pg.evaluate("for (const id of ['guideModal','npcModal','guildModal','slayerModal','stylistModal']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }"); assert pg.locator('#shopQuests .dot').count() == 1, 'red dot on the Quests tab'; pg.click('#shopQuests'); pg.wait_for_function("document.getElementById('questModal').style.display==='block' && document.getElementById('questBody').innerText.includes('Tools of the Trade')", timeout=8000)
    t = pg.inner_text('#questBody'); assert 'Not started' in t and 'Open shop' in t and 'Elowen' in t and 'Ember' in t, t
    pg.click('#qGo'); pg.wait_for_function("document.getElementById('questBody').innerText.includes('In progress')", timeout=8000)
    print('qp', pg.evaluate('window.__osd.me.quests[0].qp'), 'gold', pg.evaluate('window.__osd.me.inv.filter(Boolean).filter(s=>s.id==="gold").map(s=>s.qty)'))
    pg.screenshot(path=f'{out}/quest3.png'); print('page errors:', errs); assert not errs; b.close()
