"""Headless-Chrome test: Bender gets the Admin tab and can kick a victim from the GUI; the victim sees the reason and
the login screen; a normal player has no Admin tab and a typed /command is just chat. Run against a FRESH save dir."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; vname = 'Vic' + str(int(time.time()) % 100000)
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    def page(name):
        pg = b.new_page(viewport={'width': 1280, 'height': 760}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.fill('#u', name); pg.fill('#pw', 'smokepass1'); pg.click('#bCreate')
        pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); return pg
    adm = page('Bender'); vic = page(vname); adm.wait_for_timeout(1500)
    assert adm.evaluate('window.__osd.role') == 'admin' and vic.evaluate('window.__osd.role') == 'player'
    assert not vic.is_visible('#icoAdmin'), 'player must not see the Admin icon'
    adm.click('#icoAdmin'); adm.fill('#aT', vname); adm.fill('#aR', 'ui test')
    adm.click('button[data-c^="setlevel"]') if False else None
    adm.select_option('#aS', 'blade'); adm.fill('#aV', '60'); adm.click('button[data-c^="setlevel"]'); adm.wait_for_timeout(800)
    assert 'lvl 60' in adm.inner_text('#aOut'), adm.inner_text('#aOut')
    adm.screenshot(path=f'{out}/a1_admin_panel.png')
    vic.fill('#chatin', '/kick Bender'); vic.press('#chatin', 'Enter'); vic.wait_for_timeout(500)   # plain chat, not a command
    adm.click('button[data-c^="kick"]'); vic.wait_for_function("document.getElementById('login').style.display !== 'none'", timeout=8000)
    err = vic.inner_text('#err'); print('victim sees:', err); assert 'ui test' in err
    vic.screenshot(path=f'{out}/a2_kicked.png'); print('page errors:', errs); assert not errs
    b.close()
print('ADMIN UI OK')
