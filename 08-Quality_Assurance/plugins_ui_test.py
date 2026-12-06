"""Build 0.13.0: plugin system (sidebar, panels, Player Lookup, Lootbag, Skills XP + overlay, manager) through the real UI."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
FL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
def login(b, name, pw):
    pg = b.new_page(viewport={'width': 1400, 'height': 900}); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    pg.goto(url); pg.fill('#u', name); pg.fill('#pw', pw); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    pg.wait_for_selector('#plugbar .pbtn-ico', timeout=10000); return pg
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=FL)
    pg = login(b, 'Bender', 'benderpass1')
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    ico = lambda i: pg.click(f'#plugbar [data-plugin={i}]')
    # sidebar: 3 plugins + manager, each with an icon image
    ids = pg.evaluate("[...document.querySelectorAll('#plugbar .pbtn-ico')].map(b => b.dataset.plugin)"); print(ids)
    assert ids == ['lookup', 'lootbag', 'xptracker', 'quests', 'infobox', 'competition', 'snapboxes', 'tcg', 'manager'], ids
    assert pg.evaluate("[...document.querySelectorAll('#plugbar img')].every(i => i.src.startsWith('data:image/png') && i.src.length > 200)")
    # open two panels at once; collapse / expand / close; game still accepts input
    ico('lootbag'); pg.wait_for_timeout(300); ico('xptracker'); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelectorAll('#plugpanels .pplug').length") == 1, 'one panel at a time'
    assert pg.evaluate("document.querySelectorAll('.pb-col').length") == 0, 'no collapse button'
    pg.screenshot(path=f'{out}/p1_open.png')
    x0 = pg.evaluate("[window.__osd.players.get(window.__osd.myId).tx, window.__osd.players.get(window.__osd.myId).tz]")
    send({'type': 'move', 'x': round(x0[0]) + 2, 'y': round(x0[1])}); pg.wait_for_timeout(2500)
    x1 = pg.evaluate("[window.__osd.players.get(window.__osd.myId).tx, window.__osd.players.get(window.__osd.myId).tz]"); print(x0, x1)
    # ---- Skills XP: gain xp, settings, overlay
    send({'type': 'admin', 'line': 'addxp Bender blade 500'}); pg.wait_for_timeout(800); pg.evaluate("window.__osd.fireEvent({type: 'xp', skill: 'blade', amount: 500})"); pg.wait_for_timeout(1500)
    t = pg.inner_text('.pplug[data-plugin=xptracker]'); print(t[:300]); assert '+500 xp' in t and 'Levels gained' in t, t
    pg.click('.pplug[data-plugin=xptracker] .pb-set'); pg.wait_for_selector('.pplug[data-plugin=xptracker] [data-k=overlay]')
    pg.check('.pplug[data-plugin=xptracker] [data-k=overlay]'); pg.wait_for_selector('#plugover .pover', timeout=5000); assert 'Skills XP' in pg.inner_text('#plugover')
    pg.click('.pplug[data-plugin=xptracker] [data-none=tracked]'); pg.wait_for_timeout(1300); assert 'show up here' in pg.inner_text('.pplug[data-plugin=xptracker] .xpl')
    pg.click('.pplug[data-plugin=xptracker] [data-all=tracked]'); pg.wait_for_timeout(1300)
    pg.screenshot(path=f'{out}/p3_xp.png')
    # merged xp line: two skills in one tick -> ONE element containing both
    pg.evaluate("window.__osd.fireEvent({type: 'xp', skill: 'blade', amount: 4}); window.__osd.fireEvent({type: 'xp', skill: 'vigor', amount: 1.3})"); pg.wait_for_timeout(300)
    drops = pg.evaluate("[...document.querySelectorAll('.xpdrop')].map(e => e.textContent)"); print(drops); assert any('+4 Blade' in d and '+1.3 Vigor' in d for d in drops) and len(drops) == 1, drops
    # skills only appear after gains; hide-at-99 option exists
    assert 'Mining' not in pg.inner_text('.pplug[data-plugin=xptracker] .xpl') and 'Blade' in pg.inner_text('.pplug[data-plugin=xptracker] .xpl')
    # kill tracker: 20 skitters -> bone + marks tracked per monster, hide bones
    for _ in range(20): pg.evaluate("window.__osd.fireEvent({type: 'lootdrop', monster: 'marsh_skitter', drops: [{id: 'bone', qty: 1}, {id: 'gold', qty: 7}]})")
    ico('lootbag'); pg.wait_for_timeout(500); t = pg.inner_text('.pplug[data-plugin=lootbag]'); assert 'x20 kills' in t and 'x20' in t and 'x140' in t, t
    pg.screenshot(path=f'{out}/p6_kills.png')
    before = pg.inner_text('.pplug[data-plugin=lootbag] .kc'); pg.click('.pplug[data-plugin=lootbag] [data-hide=bone]'); pg.wait_for_timeout(300)
    after = pg.inner_text('.pplug[data-plugin=lootbag] .kc'); assert 'Old bone' in before and 'Old bone' not in after and 'x140' in after, after
    assert 'Hidden items (1)' in pg.inner_text('.pplug[data-plugin=lootbag]')
    pg.click('.pplug[data-plugin=lootbag] summary:has-text("Hidden items")'); pg.click('.pplug[data-plugin=lootbag] [data-show=bone]'); pg.wait_for_timeout(300); assert 'Old bone' in pg.inner_text('.pplug[data-plugin=lootbag] .kc')
    # panels live in the dock now: Alt+drag does NOT pull one out; native right-click menu is blocked
    box = lambda: pg.evaluate("(() => { const r = document.querySelector('.pplug[data-plugin=lootbag] .ph').getBoundingClientRect(); return [r.left + 40, r.top + 8]; })()")
    x, y = box(); pg.keyboard.down('Alt'); pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x - 300, y + 120, steps=5); pg.mouse.up(); pg.keyboard.up('Alt'); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelector('.pplug[data-plugin=lootbag]').parentElement.id") == 'plugpanels'
    pg.evaluate("window.__osd.fireEvent({type: 'lootdrop', monster: 'marsh_skitter', drops: []})"); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelectorAll('.pplug[data-plugin=lootbag] .kc').length") >= 1   # still works while floating
    prevented = pg.evaluate("['#view', '#plugbar', '.pplug[data-plugin=lootbag] .pbody', '#hud', '.slot'].map(s => { const el = document.querySelector(s); if (!el) return 'missing ' + s; const ev = new MouseEvent('contextmenu', {bubbles: true, cancelable: true}); el.dispatchEvent(ev); return ev.defaultPrevented; })"); print(prevented)
    assert all(v is True for v in prevented), prevented
    # per-monster collapse + collapse/expand all + window expand
    for _ in range(3): pg.evaluate("window.__osd.fireEvent({type: 'lootdrop', monster: 'thornhide_boar', drops: [{id: 'bone', qty: 1}]})")
    pg.wait_for_timeout(300); assert pg.evaluate("document.querySelectorAll('.pplug[data-plugin=lootbag] .kc').length") == 2
    pg.click('.pplug[data-plugin=lootbag] [data-fold=marsh_skitter]'); pg.wait_for_timeout(200)
    assert pg.evaluate("document.querySelectorAll('.pplug[data-plugin=lootbag] .kc')[0].querySelectorAll('.kl').length + document.querySelectorAll('.pplug[data-plugin=lootbag] .kc')[1].querySelectorAll('.kl').length") == 1
    pg.click('.pplug[data-plugin=lootbag] [data-foldall=shut]'); pg.wait_for_timeout(200); assert pg.evaluate("document.querySelectorAll('.pplug[data-plugin=lootbag] .kl').length") == 0
    pg.click('.pplug[data-plugin=lootbag] [data-foldall=open]'); pg.wait_for_timeout(200); assert pg.evaluate("document.querySelectorAll('.pplug[data-plugin=lootbag] .kl').length") >= 3
    w0 = pg.evaluate("document.querySelector('.pplug[data-plugin=lootbag]').getBoundingClientRect().width")
    pg.click('.pplug[data-plugin=lootbag] .pb-wide'); pg.wait_for_timeout(300)
    r = pg.evaluate("(() => { const e = document.querySelector('.pplug[data-plugin=lootbag]'), b = e.querySelector('.pbody'); return [e.getBoundingClientRect().width, b.scrollHeight - b.clientHeight, e.getBoundingClientRect().left]; })()"); print('expand', w0, r)
    assert r[0] > w0 + 100 and r[1] <= 1 and r[2] >= 0, r   # wider window, no hidden content, still on screen
    pg.screenshot(path=f'{out}/p7_expanded.png'); pg.click('.pplug[data-plugin=lootbag] .pb-wide')
    assert not pg.evaluate("!!document.querySelector('.pplug[data-plugin=lootbag] [data-view]')")
    # settings persist across reload (localStorage adapter)
    saved = pg.evaluate("localStorage.getItem('osd.plugins.v1.Bender')"); assert saved and '"overlay":true' in saved.replace(' ', ''), saved
    # ---- second player so lookup has someone else
    pg2 = login(b, 'Kiddo', 'kiddopass1'); pg2.evaluate("window.__osd.ws.send(JSON.stringify({type:'admin',line:'x'}))")
    pg.click('#plugbar [data-plugin=lookup]'); pg.wait_for_selector('.pplug[data-plugin=lookup] .pin')
    pg.fill('.pplug[data-plugin=lookup] .pin', 'Kid'); pg.wait_for_selector('.pplug[data-plugin=lookup] [data-pick=Kiddo]', timeout=20000)
    pg.click('.pplug[data-plugin=lookup] [data-pick=Kiddo]'); pg.wait_for_selector('.pplug[data-plugin=lookup] .avatar', timeout=5000); pg.wait_for_timeout(500)
    t = pg.inner_text('.pplug[data-plugin=lookup]'); assert 'Kiddo' in t and 'Online' in t and 'Combat level' in t and 'Total XP' in t, t
    assert pg.evaluate("document.querySelector('.pplug[data-plugin=lookup] .avatar').src.length") > 1500
    pg.screenshot(path=f'{out}/p4_lookup.png')
    # offline + privacy
    pg2.close(); pg.wait_for_timeout(1500)
    pg.fill('.pplug[data-plugin=lookup] .pin', 'Kiddo'); pg.click('.pplug[data-plugin=lookup] .go'); pg.wait_for_timeout(1200)
    assert 'Offline' in pg.inner_text('.pplug[data-plugin=lookup]')
    pg.fill('.pplug[data-plugin=lookup] .pin', 'Nobodyhere'); pg.click('.pplug[data-plugin=lookup] .go'); pg.wait_for_timeout(1000); assert 'No player' in pg.inner_text('.pplug[data-plugin=lookup]')
    pg.click('.pplug[data-plugin=lookup] .mine'); pg.wait_for_timeout(1000); assert 'Bender' in pg.inner_text('.pplug[data-plugin=lookup] .lkres') and 'Blade' in pg.text_content('.pplug[data-plugin=lookup] .lkres')
    rt = pg.inner_text('.pplug[data-plugin=lookup] .lkres'); assert 'Playing since' in rt and 'sessions' in rt and 'Monsters (' in rt and 'Accomplishments' in rt and 'Guild undefined' not in rt, rt[:400]
    L = '.pplug[data-plugin=lookup] '
    assert pg.evaluate("[...document.querySelectorAll('.pplug[data-plugin=lookup] .lkres details')].filter(d => d.open).length") == 0, 'all dropdowns start collapsed'
    sm = pg.evaluate("[...document.querySelectorAll('.pplug[data-plugin=lookup] .lkres summary')].map(s => s.textContent.trim().split(' ')[0])"); print(sm); assert sm[:3] == ['Skills', "Adventurers'", 'Pets'] and sm[-1] == 'Accomplishments', sm
    pg.click(L + 'summary:has-text("Accomplishments")'); pg.click(L + '[data-lt=quests]'); pg.click(L + '[data-lt=acct]'); pg.click(L + '[data-lt=ach]')
    assert pg.evaluate("[...document.querySelectorAll('.pplug[data-plugin=lookup] .lkres details')].filter(d => d.open).length") == 1, 'tab switching must not open other dropdowns'
    pg.click('.pplug[data-plugin=lookup] [data-lt=quests]'); rq = pg.inner_text('.pplug[data-plugin=lookup] .lkres'); assert 'Friendly Faces' in rq, rq[:300]
    pg.click('.pplug[data-plugin=lookup] [data-lt=acct]'); ra = pg.inner_text('.pplug[data-plugin=lookup] .lkres'); assert 'Time played' in ra and 'Total XP' in ra, ra[:300]
    # ---- manager: disable lootbag -> its icon disappears; enable again
    ico('manager'); pg.wait_for_selector('.pplug[data-plugin=manager] [data-en=lootbag]')
    pg.uncheck('.pplug[data-plugin=manager] [data-en=lootbag]', force=True); pg.wait_for_timeout(300)
    assert pg.evaluate("!document.querySelector('#plugbar [data-plugin=lootbag]') && !document.querySelector('.pplug[data-plugin=lootbag]')")
    pg.check('.pplug[data-plugin=manager] [data-en=lootbag]', force=True); pg.wait_for_timeout(300); assert pg.evaluate("!!document.querySelector('#plugbar [data-plugin=lootbag]')")
    pg.screenshot(path=f'{out}/p5_manager.png')
    # reload: panel layout + settings restored
    pg.reload(); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bLogin'); pg.wait_for_function('window.__osd.myId', timeout=20000); pg.wait_for_selector('#plugbar .pbtn-ico', timeout=10000); pg.wait_for_timeout(800)
    assert pg.evaluate("document.querySelectorAll('#plugpanels .pplug').length === 1 && !!document.querySelector('#plugover .pover')"), 'the last open panel comes back after a reload'
    print(pg.errs); assert not pg.errs; b.close()
print('PLUGINS UI OK')
