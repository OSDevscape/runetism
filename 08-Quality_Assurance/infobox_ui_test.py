"""0.40.0: plugin bar on the far right + Infoboxes plugin (skill / Slayer / guild boxes)."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
FL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=FL)
    pg = b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.fill('#u', 'Infoy'); pg.fill('#pw', 'infoypass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    pg.wait_for_selector('#plugbar .pbtn-ico')
    r = pg.evaluate("(() => { const r = document.getElementById('plugbar').getBoundingClientRect(); const g = document.getElementById('right').getBoundingClientRect(); return [r.right, r.top, r.bottom, innerWidth, innerHeight, g.right] })()"); print(r)
    assert r[0] == r[3] and r[1] == 0 and r[2] == r[4], 'plugin bar is a full-height column at the far right'
    assert r[5] <= r[3] - 40, 'game side panel sits left of the plugin bar'
    pg.click('#plugbar [data-plugin=manager]'); pg.wait_for_selector('[data-en=infobox]'); pg.check('[data-en=infobox]'); pg.wait_for_selector('#plugbar [data-plugin=infobox]')
    pg.click('#plugbar [data-plugin=infobox]'); pg.wait_for_selector('.pplug[data-plugin=infobox]')
    pr = pg.evaluate("document.querySelector('.pplug[data-plugin=infobox]').getBoundingClientRect().right"); assert pr <= r[3] - 44, pr   # panel opens left of the bar
    pg.click('.pplug[data-plugin=infobox] .pb-set'); pg.wait_for_selector('.pplug[data-plugin=infobox] [data-k=ovSkill]')
    P = '.pplug[data-plugin=infobox] '
    pg.check(P + '[data-k=ovSlayer]'); pg.check(P + '[data-k=ovGuild]'); pg.wait_for_timeout(1500)
    fire = lambda ev: pg.evaluate('e => window.__osd.fireEvent(e)', ev)
    me = pg.evaluate('window.__osd.myId')
    # skill box: appears after XP, shows numbers + ticks
    assert pg.locator('.pover[data-plugin="infobox:skill"]').count() == 1
    assert pg.evaluate("getComputedStyle(document.querySelector('.pover[data-plugin=\"infobox:skill\"]')).display") == 'none'
    sk = pg.evaluate("Object.keys(window.__osd.info.defs.skills)[0]")
    for i in range(3): fire({'type': 'xp', 'to': me, 'skill': sk, 'amount': 25}); fire({'type': 'gathered', 'to': me, 'skill': sk, 'item': 'logs', 'qty': 1})
    pg.evaluate("window.__tki = setInterval(() => { window.__osd.me.tk = { k: 'gather', left: 3, of: 5 }; }, 50)"); pg.wait_for_timeout(1500)
    t = pg.inner_text('.pover[data-plugin="infobox:skill"]'); print(t)
    assert 'Gained' in t and '75' in t and 'Per hour' in t and 'Actions left' in t and 'Made' not in t and 'ticks' not in t, t
    t = pg.inner_text('.pover[data-plugin="infobox:timer"]'); print(t); assert 'Action timer' in t and 'Next action' in t and '4 ticks' in t, t
    pg.evaluate("clearInterval(window.__tki); window.__osd.me.tk = null"); pg.wait_for_timeout(1300)
    assert pg.evaluate("getComputedStyle(document.querySelector('.pover[data-plugin=\"infobox:timer\"]')).display") == 'none'
    # slayer box: hidden with no job, on by default
    assert pg.evaluate("getComputedStyle(document.querySelector('.pover[data-plugin=\"infobox:slayer\"]')).display") == 'none'
    pg.evaluate("window.__sli = setInterval(() => { window.__osd.me.slayer = { ...window.__osd.me.slayer, task: { monster: 'x', name: 'Marsh Skitter', floors: [1, 4], total: 30, left: 12 }, streak: 2, points: 5 }; }, 50)"); pg.wait_for_timeout(1500)
    t = pg.inner_text('.pover[data-plugin="infobox:slayer"]'); print(t); assert 'Marsh Skitter' in t and '30' in t and '12' in t and 'Dungeon floor' in t and '1, 4' in t and 'You are on' in t and 'Outside' in t, t
    # guild box: real server reply, tabs
    pg.wait_for_function("document.querySelector('.pover[data-plugin=\"infobox:guild\"] [data-tab]')", timeout=15000)
    t = pg.inner_text('.pover[data-plugin="infobox:guild"]'); print(t); assert 'Daily' in t and 'Weekly' in t and 'Monthly' in t and 'Resets in' in t, t
    d0 = pg.inner_text('.pover[data-plugin="infobox:guild"] .ijob')
    pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:guild\"] [data-tab=monthly]').click()"); pg.wait_for_timeout(1300)   # the wider side panel can sit over this box
    assert pg.evaluate("document.querySelector('.pover[data-plugin=\"infobox:guild\"] .ibtn.on').dataset.tab") == 'monthly'
    assert pg.locator('.pplug[data-plugin=infobox] .ibtn.on[data-tab=monthly]').count() == 1   # same tabs inside the panel
    pg.screenshot(path=f'{out}/infobox.png'); assert not errs, errs; print('infobox ui ok')
