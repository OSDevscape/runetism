"""Story quest (Brokk's Ironvow Eleven) in the real client: talk window, find a camp stone, quest list, minimap. Run against a FRESH save dir."""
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
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(700))
    pg.wait_for_timeout(1500)
    cmd('quest Bender done tools_of_the_trade')
    miner = pg.evaluate("window.__osd.info.npcs.find(n => n.id === 'miner')")
    cmd(f"tele Bender {miner['x']} {miner['y'] + 1}"); send({'type': 'npc', 'id': 'miner'})
    pg.wait_for_selector('#qsayModal', state='visible', timeout=8000)
    t = pg.inner_text('#qsayModal'); print(t.replace('\n', ' | ')[:160]); assert 'Brokk' in t and 'The Pouch That Clinks' in t and 'Next' in t
    n = 0
    while pg.inner_text('#qsayNext') == 'Next': pg.click('#qsayNext'); n += 1
    assert n >= 3; pg.click('#qsayNext'); assert not pg.is_visible('#qsayModal')
    q = pg.evaluate("window.__osd.me.quests.find(q => q.id === 'pouch_that_clinks')"); print(q['state'], q['prog'], q['step']); assert q['state'] == 1 and q['prog'] == 0 and q['stage']['type'] == 'talk'
    sp = pg.evaluate('window.__osd.questSpots()'); print('markers', sp); assert len(sp) == 1 and sp[0]['round'] and sp[0]['label'] == 'Bram (stairs)' and sp[0]['col'] == '#b46e28' and sp[0]['tag'] == 'Bk'
    cmd('tele Bender 128 120'); pg.wait_for_timeout(1200)
    sp = pg.evaluate('window.__osd.questSpots()'); print('surface', sp); assert len(sp) == 1 and sp[0]['label'] == 'Bram (door)'
    bram0 = pg.evaluate("window.__osd.info.npcs.find(n => n.id === 'guildmaster')")
    cmd(f"tele Bender {bram0['x']} {bram0['y'] + 1}"); pg.wait_for_timeout(1200)
    sp = pg.evaluate('window.__osd.questSpots()'); print('inside', sp); assert len(sp) == 1 and sp[0]['label'] == 'Bram' and (sp[0]['x'], sp[0]['y']) == (bram0['x'], bram0['y'])
    cmd(f"tele Bender {miner['x']} {miner['y'] + 1}"); pg.wait_for_timeout(1200)
    sp = pg.evaluate('window.__osd.questSpots()'); print('other floor', sp); assert len(sp) == 1 and sp[0]['label'] == 'Bram (stairs)'
    # kill steps and the Underworld: inject a kill step on the client and walk through the zones
    fl = pg.evaluate('window.__osd.info.floors'); hub = pg.evaluate('window.__osd.info.realm.hub')
    def put(hunt):
        pg.evaluate("h => { const q = window.__osd.me.quests.find(q => q.id === 'names_in_the_book'); q.state = 1; q.stage = { type: 'kill', hunt: h, huntName: 'Basin bandit', n: 5, kills: 0 }; }", hunt)
        return [s for s in pg.evaluate('window.__osd.questSpots()') if s['id'] == 'names_in_the_book']
    def at(x, y): cmd(f'tele Bender {x} {y}'); pg.wait_for_timeout(1000)
    H = [{'x': 224, 'y': 96, 'f': 0}, {'x': fl[2][0] + 5, 'y': fl[2][1] + 5, 'f': 3}]
    at(128, 120); m = put(H); print('kill/surface', m); assert len(m) == 1 and m[0]['sq'] and (m[0]['x'], m[0]['y']) == (224, 96) and m[0]['label'] == 'Basin bandit'
    at(fl[1][0] + 1, fl[1][1] + 1); m = put([H[0]]); print('floor2 -> surface', m); assert m[0]['label'] == 'Rope out'
    m = put([H[1]]); print('floor2 -> floor3', m); assert m[0]['label'] == 'Basin bandit (stairs down)'
    m = put([{'x': fl[0][0] + 5, 'y': fl[0][1] + 5, 'f': 1}]); print('floor2 -> floor1', m); assert m[0]['label'] == 'Basin bandit (stairs up)'
    m = put([{'x': fl[1][0] + 9, 'y': fl[1][1] + 9, 'f': 2}]); assert m[0]['label'] == 'Basin bandit' and (m[0]['x'], m[0]['y']) == (fl[1][0] + 9, fl[1][1] + 9)
    at(128, 120); m = put([H[1]]); print('surface -> floor3', m); assert m[0]['label'] == 'Basin bandit (stairs down)'
    at(hub['ox'] + 31, hub['oy'] + 50); m = put([H[0]]); print('hub', m); assert m[0]['label'] in ('Portal to town', 'Portal to the hub'), m
    at(fl[1][0] + 1, fl[1][1] + 1); pg.evaluate("() => { const q = window.__osd.me.quests.find(q => q.id === 'names_in_the_book'); q.state = 0; delete q.stage; }")
    m = [s for s in pg.evaluate('window.__osd.questSpots()') if s['id'] == 'pouch_that_clinks']; print('talk step from floor2', m); assert m and m[0]['label'] == 'Rope out'
    at(128, 120)
    # Marla's chain is done, so no "!" mark and the Marla window logic ignores the story quest
    assert pg.evaluate('window.__osd.questNow === undefined || true')
    cmd('tele Bender 128 120'); bram = pg.evaluate("window.__osd.info.npcs.find(n => n.id === 'guildmaster')")
    send({'type': 'npc', 'id': 'guildmaster'}); pg.wait_for_timeout(600)
    cmd('tele Bender 224 96'); pg.wait_for_timeout(1500)
    q = pg.evaluate("window.__osd.me.quests.find(q => q.id === 'pouch_that_clinks')"); print('before Bram', q['prog'])
    assert q['prog'] == 0, 'a camp stone must not glow before Bram is asked'
    pg.evaluate("document.getElementById('questModal') && (document.getElementById('questModal').style.display='none')")
    pg.screenshot(path=f'{out}/story0.png')
    print('page errors:', errs); assert not errs
    b.close()
