"""Skill of the Week plugin: shows this week's skill, your XP gained, place and time left. Run against a FRESH save dir."""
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
    pg.wait_for_function('window.__osd.me.comp && window.__osd.me.comp.on', timeout=10000)
    c = pg.evaluate('window.__osd.me.comp'); print(c); assert c['gain'] == 0 and c['rank'] == 1 and c['endsIn'] > 0 and c['of'] == 18
    name = pg.evaluate(f"window.__osd.info.defs.skills['{c['skill']}'].name")
    pg.click('#plugbar [data-plugin=competition]'); pg.wait_for_selector('.pplug[data-plugin=competition] .ibox', timeout=8000)
    t = pg.inner_text('.pplug[data-plugin=competition]'); print(t.replace('\n', ' | ')); assert name in t and 'Skill of the Week' in t and 'Week ends in' in t and '0 XP' in t
    cmd(f"addxp Bender {c['skill']} 1234"); pg.wait_for_function("window.__osd.me.comp.gain >= 1234", timeout=8000)
    pg.wait_for_function("document.querySelector('.pplug[data-plugin=competition]').innerText.includes('1,234 XP')", timeout=8000)
    other = [k for k in pg.evaluate('Object.keys(window.__osd.info.defs.skills)') if k != c['skill']][0]
    cmd(f"addxp Bender {other} 777"); pg.wait_for_timeout(1500); assert pg.evaluate('window.__osd.me.comp.gain') == 1234, 'only this week\'s skill counts'
    pg.screenshot(path=f'{out}/competition_plugin.png'); print('page errors:', errs); assert not errs; b.close()
