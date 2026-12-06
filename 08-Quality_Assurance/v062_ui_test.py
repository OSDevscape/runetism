"""Headless-Chrome test for 0.6.2: admin target list shows real names, chest amount buttons move many items, Remember me.
Run against a FRESH save dir."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; vname = 'Vic' + str(int(time.time()) % 100000)
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
READY = 'window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    def newpage(ctx=None):
        pg = ctx.new_page() if ctx else b.new_page(viewport={'width': 1280, 'height': 760}); pg.on('pageerror', lambda e: errs.append(str(e))); return pg
    adm = newpage(); adm.goto(url); adm.fill('#u', 'Bender'); adm.fill('#pw', 'smokepass1'); adm.click('#bCreate'); adm.wait_for_function(READY, timeout=15000); adm.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    ctx = b.new_context(); vic = newpage(ctx); vic.goto(url); vic.fill('#u', vname); vic.fill('#pw', 'smokepass1'); vic.check('#rem'); vic.click('#bCreate'); vic.wait_for_function(READY, timeout=15000); vic.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    adm.wait_for_timeout(1500); adm.click('#icoAdmin'); adm.wait_for_timeout(1500)
    opts = adm.evaluate("[...document.querySelectorAll('#aWho option')].map(o=>o.value)"); print('datalist:', opts)
    assert vname in opts and 'Bender' in opts and 'undefined' not in opts
    # remember me
    saved = vic.evaluate("localStorage.getItem('osd.remember')"); assert saved and 'password' not in saved.lower(), saved
    vic.reload(); vic.wait_for_function(READY, timeout=15000); vic.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); print('auto-login OK as', vic.evaluate('window.__osd.name'))
    # log out clears
    vic.click('#icoCfg'); vic.click('#sLogout'); vic.wait_for_timeout(1000)
    assert vic.evaluate("localStorage.getItem('osd.remember')") is None
    vic.wait_for_selector('#login', state='visible'); print('logout OK')
    # chest amount buttons (non-stackable items)
    send = lambda o: adm.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), adm.wait_for_timeout(400))
    cmd('tele Bender 126 132'); cmd('give Bender raw_shrimp 12')
    cnt = lambda: adm.evaluate("window.__osd.me.inv.filter(x=>x&&x.id==='raw_shrimp').length")
    idx = lambda: adm.evaluate("window.__osd.me.inv.findIndex(x=>x&&x.id==='raw_shrimp')")
    send({'type': 'chest', 'kind': 'personal'}); adm.wait_for_selector('#pinA', timeout=5000)
    adm.fill('#pinA', '1357'); adm.fill('#pinB', '1357'); adm.click('#pinGo'); adm.wait_for_selector('.cgrid.pack', timeout=5000)
    n0 = cnt(); assert n0 >= 12, n0
    adm.click('#chestBody .cqty [data-q="10"]'); adm.click('.cgrid.pack .slot[data-i="%d"]' % idx()); adm.wait_for_timeout(600)
    print('after deposit 10:', cnt()); assert cnt() == n0 - 10, cnt()
    adm.click('#chestBody .cqty [data-q="0"]'); adm.click('.cgrid.pack .slot[data-i="%d"]' % idx()); adm.wait_for_timeout(600)
    assert cnt() == 0, cnt(); print('chest amount buttons OK')
    assert not errs, errs
    b.close()
print('V062 UI OK')
