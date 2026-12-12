"""0.40.0: plugin dock pushes the game over, 🔌 collapse button, Snapboxes (hold Alt, snap / un-snap floating boxes)."""
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
FL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=FL)
    pg = b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Snappy'); pg.fill('#pw', 'snappypass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    pg.wait_for_selector('#plugbar .pbtn-ico')
    W = lambda sel: pg.evaluate(f"document.querySelector('{sel}').getBoundingClientRect().width")
    R = lambda sel: pg.evaluate(f"document.querySelector('{sel}').getBoundingClientRect().right")
    # --- no panel open: only the 44 px bar eats space
    assert W('canvas#view') == 1400 - 44, W('canvas#view'); assert pg.evaluate("window.__osd && 1") 
    # --- open a panel: dock appears and pushes everything (canvas, side panel) left
    pg.click('#plugbar [data-plugin=manager]'); pg.wait_for_selector('.pplug[data-plugin=manager]'); pg.wait_for_timeout(300)
    assert W('#plugpanels') == 300 and R('#plugpanels') == 1400 - 44, (W('#plugpanels'), R('#plugpanels'))
    assert W('canvas#view') == 1400 - 44 - 300, W('canvas#view'); assert R('#right') <= 1400 - 344, R('#right')
    assert pg.evaluate("document.querySelector('canvas#view').width") <= (1400 - 344) * 2
    pg.screenshot(path=f'{out}/dock.png')
    # the 3D view still picks the right tile after the resize: click the canvas centre and the player starts to walk
    x0 = pg.evaluate("[window.__osd.players.get(window.__osd.myId).tx, window.__osd.players.get(window.__osd.myId).tz]")
    pg.mouse.click((1400 - 344) // 2 + 90, 450); pg.wait_for_timeout(2500)
    x1 = pg.evaluate("[window.__osd.players.get(window.__osd.myId).tx, window.__osd.players.get(window.__osd.myId).tz]"); assert x0 != x1, (x0, x1)
    # --- wide toggle makes the dock wider; closing the last panel gives the space back
    pg.click('.pplug[data-plugin=manager] .pb-wide'); pg.wait_for_timeout(200); assert W('#plugpanels') == 440
    pg.click('.pplug[data-plugin=manager] .pb-wide'); pg.click('.pplug[data-plugin=manager] .pb-x'); pg.wait_for_timeout(200)
    assert pg.evaluate("getComputedStyle(document.getElementById('plugpanels')).display") == 'none' and W('canvas#view') == 1400 - 44
    # --- plug button under the zone name collapses the bar (and the dock), and brings it back
    pg.evaluate("document.getElementById('zone').textContent = 'Hollowmere Old Market Quarter'"); pg.wait_for_timeout(100)
    zb = pg.evaluate("(() => { const z = document.getElementById('zone').getBoundingClientRect(), t = document.getElementById('plugToggle').getBoundingClientRect(), m = document.getElementById('mapwrap').getBoundingClientRect(); return [z.bottom <= t.top || z.right <= t.left || z.left >= t.right, m.right - t.right <= 12, m.bottom - t.bottom <= 12, t.width >= 34, getComputedStyle(document.getElementById('plugToggle')).display] })()"); print(zb)
    assert zb[0] and zb[1] and zb[2] and zb[3], zb; assert pg.locator('#plugToggle svg').count() == 1, 'custom icon'
    pg.screenshot(path=f'{out}/plugbtn.png', clip={'x': 1050, 'y': 0, 'width': 350, 'height': 190})
    pg.click('#plugToggle'); pg.wait_for_timeout(200)
    assert pg.evaluate("getComputedStyle(document.getElementById('plugbar')).display") == 'none' and W('canvas#view') == 1400, W('canvas#view')
    pg.click('#plugToggle'); pg.wait_for_timeout(200); assert W('canvas#view') == 1356 and pg.evaluate("getComputedStyle(document.getElementById('plugbar')).display") != 'none'
    # --- Infoboxes: switch the Slayer + Guild boxes on
    pg.click('#plugbar [data-plugin=manager]'); pg.wait_for_selector('[data-en=infobox]'); pg.check('[data-en=infobox]'); pg.wait_for_selector('#plugbar [data-plugin=infobox]')
    pg.click('#plugbar [data-plugin=infobox]'); pg.click('.pplug[data-plugin=infobox] .pb-set'); pg.wait_for_selector('.pplug[data-plugin=infobox] [data-k=ovSlayer]')
    pg.check('.pplug[data-plugin=infobox] [data-k=ovSlayer]'); pg.check('.pplug[data-plugin=infobox] [data-k=ovGuild]')
    pg.evaluate("window.__sli = setInterval(() => { window.__osd.me.slayer = { ...window.__osd.me.slayer, task: { monster: 'x', name: 'Marsh Skitter', total: 30, left: 12 }, streak: 2, points: 5 }; }, 50)"); pg.wait_for_timeout(1500)
    pg.click('#plugbar [data-plugin=infobox]'); pg.click('#plugbar [data-plugin=manager]'); pg.wait_for_timeout(300)   # close both panels
    sl = '.pover[data-plugin="infobox:slayer"]'; assert pg.locator(sl).count() == 1
    # snap boxes are invisible until Alt is held
    sb = '#plugsnap .snapbox'; assert pg.locator(sb).count() == 3
    bw = lambda: pg.evaluate("getComputedStyle(document.querySelector('#plugsnap .snapbox')).borderTopColor")
    assert bw() == 'rgba(0, 0, 0, 0)', bw()
    pg.keyboard.down('Alt'); pg.wait_for_timeout(200); assert pg.evaluate("document.body.classList.contains('snapedit')") and bw() != 'rgba(0, 0, 0, 0)'
    pg.screenshot(path=f'{out}/snap_alt.png')
    # Alt+drag the Slayer box into snap box 2
    # with a plugin panel open, the wider side panel slides over a floating box: move the Slayer box to open ground first
    pg.evaluate("(sel) => { const e = document.querySelector(sel); e.style.left = '260px'; e.style.top = '420px'; }", sl); pg.wait_for_timeout(200)
    bb = pg.locator(sl).bounding_box(); s2 = pg.locator(sb).nth(1).bounding_box()
    pg.mouse.move(bb['x'] + 20, bb['y'] + 8); pg.mouse.down(); pg.mouse.move(s2['x'] + 30, s2['y'] + 20, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:slayer\"]').parentElement.dataset.id") == 'b2'
    # the SNAP BOX itself floats: Alt + drag its edge moves it, and the box inside moves with it
    e = pg.locator(sb).nth(1).bounding_box(); before = pg.locator(sl).bounding_box()
    sy = e['y'] + e['height'] / 2; pg.mouse.move(e['x'] + 1, sy); pg.mouse.down(); pg.mouse.move(e['x'] + 301, sy + 200, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    after = pg.locator(sl).bounding_box(); print('moved', before, after); assert abs(after['x'] - before['x'] - 300) < 4 and abs(after['y'] - before['y'] - 200) < 4
    pg.keyboard.up('Alt'); pg.wait_for_timeout(200); assert bw() == 'rgba(0, 0, 0, 0)'
    assert pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:slayer\"]').classList.contains('snapped')")
    r1 = pg.locator(sl).bounding_box(); pg.mouse.move(r1['x'] + 20, r1['y'] + 8); pg.mouse.down(); pg.mouse.move(r1['x'] + 220, r1['y'] + 100, steps=5); pg.mouse.up(); pg.wait_for_timeout(200)
    assert pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:slayer\"]').parentElement.dataset.id") == 'b2', 'a snapped box can not be dragged without Alt'
    ls = pg.evaluate("localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('osd.plugins')))"); assert '"snap":{"infobox:slayer":"b2"}' in ls.replace(' ', ''), ls[:400]
    pg.screenshot(path=f'{out}/snap_done.png')
    # --- Snapboxes panel: add / remove, per-box direction, per-floating-box choice
    pg.click('#plugbar [data-plugin=snapboxes]'); P = '.pplug[data-plugin=snapboxes] '; pg.wait_for_selector(P + '[data-add]')
    assert 'Slayer box' in pg.inner_text(P + '.pbody') and pg.locator(P + '[data-dir]').count() == 3
    pg.click(P + '[data-add]'); pg.wait_for_timeout(300); assert pg.locator(sb).count() == 4 and pg.locator(P + '[data-dir]').count() == 4
    pg.select_option(P + '[data-dir="b2"]', 'h'); pg.wait_for_timeout(300); assert pg.evaluate("getComputedStyle(document.querySelector('#plugsnap .snapbox[data-id=b2]')).flexDirection") == 'row'
    assert pg.evaluate("getComputedStyle(document.querySelector('#plugsnap .snapbox[data-id=b1]')).flexDirection") == 'column', 'each box has its own direction'
    pg.select_option(P + '[data-dir="b2"]', 'v'); pg.wait_for_timeout(300)
    pg.select_option(P + 'select[data-box="infobox:slayer"]', 'b4'); pg.wait_for_timeout(400); assert pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:slayer\"]').parentElement.dataset.id") == 'b4'
    pg.select_option(P + 'select[data-box="infobox:slayer"]', ''); pg.wait_for_timeout(400); assert pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:slayer\"]').parentElement.id") == 'plugover'
    pg.select_option(P + 'select[data-box="infobox:slayer"]', 'b4'); pg.wait_for_timeout(300)
    pg.click(P + '[data-rm="b4"]'); pg.wait_for_timeout(400)
    assert pg.locator(sb).count() == 3 and pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:slayer\"]').parentElement.id") == 'plugover', 'removing a snap box sets its contents free'
    for i in ('b1', 'b2', 'b3'): pg.click(P + f'[data-rm="{i}"]'); pg.wait_for_timeout(250)
    assert pg.locator(sb).count() == 0; pg.click(P + '[data-add]'); pg.wait_for_timeout(300)
    assert pg.evaluate("document.querySelector('#plugsnap .snapbox').dataset.id") == 'b1' and pg.locator(P + '[data-dir="b1"]').count() == 1, 'after removing every box, a new one is box 1'
    pg.click(P + '[data-add]'); pg.click(P + '[data-add]'); pg.wait_for_timeout(300); assert pg.locator(sb).count() == 3
    # --- one panel at a time + no collapse button in any header
    pg.click('#plugbar [data-plugin=lootbag]'); pg.wait_for_timeout(300)
    assert pg.locator('#plugpanels .pplug').count() == 1 and pg.locator('.pplug[data-plugin=lootbag]').count() == 1 and pg.locator('.pb-col').count() == 0
    pg.click('#plugbar [data-plugin=xptracker]'); pg.wait_for_timeout(300); assert pg.locator('#plugpanels .pplug').count() == 1
    # --- Skills XP: right-click a skill -> add to screen; stays until logout; right-click the box to remove it
    sk = pg.evaluate("Object.keys(window.__osd.info.defs.skills)[0]"); me = pg.evaluate('window.__osd.myId')
    pg.evaluate("s => { window.__osd.fireEvent({type: 'xp', skill: s, amount: 40}); }", sk); pg.wait_for_selector('.pplug[data-plugin=xptracker] .xprow', timeout=5000)
    pg.click('.pplug[data-plugin=xptracker] .xprow', button='right'); pg.wait_for_selector('#pctx'); assert 'Add to screen' in pg.inner_text('#pctx')
    pg.click('#pctx div'); pg.wait_for_timeout(500)
    box = f'.pover[data-plugin="xptracker:sk_{sk}"]'; assert pg.locator(box).count() == 1; t = pg.inner_text(box); print(t); assert 'Gained' in t and '40' in t
    auto = '.pover[data-plugin="infobox:skill"]'
    assert pg.evaluate("s => getComputedStyle(document.querySelector(s)).display", auto) == 'none', 'a pinned skill does not also pop up as the automatic box'
    pg.evaluate("s => window.__osd.fireEvent({type: 'xp', skill: s, amount: 5})", sk); pg.wait_for_timeout(1500)
    assert pg.evaluate("s => getComputedStyle(document.querySelector(s)).display", auto) == 'none'
    pg.click('#plugbar [data-plugin=xptracker]'); pg.wait_for_timeout(300)                        # close the panel: box stays
    assert pg.locator(box).count() == 1
    pg.keyboard.down('Alt'); pg.click(box, button='right'); pg.keyboard.up('Alt'); pg.wait_for_selector('#pctx'); assert 'Remove from screen' in pg.inner_text('#pctx'); pg.click('#pctx div'); pg.wait_for_timeout(500); assert pg.locator(box).count() == 0
    pg.evaluate("s => window.__osd.fireEvent({type: 'xp', skill: s, amount: 5})", sk); pg.wait_for_timeout(1500)
    assert pg.evaluate("s => getComputedStyle(document.querySelector(s)).display", auto) != 'none', 'unpinned: the automatic box follows the skill again'
    pg.screenshot(path=f'{out}/snap_plugin.png'); assert not errs, errs; print('snapboxes ui ok')
