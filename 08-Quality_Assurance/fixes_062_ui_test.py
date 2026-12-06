"""0.6.2 browser test: admin target list shows real names, chest amount buttons move many items, Remember me auto-login + log out.
Run against a FRESH save dir:  python3 fixes_062_ui_test.py http://localhost:PORT outdir"""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; vname = 'Vic' + str(int(time.time()) % 100000)
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
ready = 'window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    def newpage(ctx):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return pg
    adm = newpage(b.new_context(viewport={'width': 1280, 'height': 760})); adm.goto(url); adm.fill('#u', 'Bender'); adm.fill('#pw', 'smokepass1'); adm.click('#bCreate'); adm.wait_for_function(ready, timeout=15000); adm.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    vctx = b.new_context(viewport={'width': 1280, 'height': 760}); vic = newpage(vctx); vic.goto(url); vic.fill('#u', vname); vic.fill('#pw', 'smokepass1'); vic.check('#rem'); vic.click('#bCreate'); vic.wait_for_function(ready, timeout=15000); vic.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    # 1. admin target list
    adm.wait_for_timeout(1500); adm.click('#icoAdmin'); adm.wait_for_timeout(1500)
    names = adm.evaluate("[...document.querySelectorAll('#aWho option')].map(o=>o.value)"); print('admin list:', names)
    assert vname in names and 'Bender' in names and 'undefined' not in names, names
    adm.screenshot(path=f'{out}/f1_admin_list.png')
    # 2. chest amounts
    def cmd(line): adm.fill('#aT', ''); adm.evaluate(f"window.__osd.ws.send(JSON.stringify({{type:'admin',line:{line!r}}}))"); adm.wait_for_timeout(600)
    cmd(f'give {vname} raw_shrimp 12'); cmd(f'tele {vname} 126 132'); vic.wait_for_timeout(1500)
    sh = lambda: vic.evaluate("window.__osd.me.inv.filter(s=>s&&s.id==='raw_shrimp').length")
    base = sh(); assert base >= 12, base
    vic.evaluate("window.__osd.ws.send(JSON.stringify({type:'chest',kind:'personal'}))")
    vic.wait_for_selector('#pinA', timeout=5000); vic.fill('#pinA', '2468'); vic.fill('#pinB', '2468'); vic.click('#pinGo')
    vic.wait_for_selector('#chestModal .cqty [data-q="10"]', timeout=5000)
    vic.click('#chestModal .cqty [data-q="10"]'); vic.click('#panel .slot[data-id="raw_shrimp"]'); vic.wait_for_timeout(1000)
    assert sh() == base - 10, (sh(), base)
    vic.click('#chestModal .cqty [data-q="0"]'); vic.click('#panel .slot[data-id="raw_shrimp"]'); vic.wait_for_timeout(1000)
    assert sh() == 0, sh(); vic.screenshot(path=f'{out}/f2_chest.png')
    vic.click('#chestModal .cqty [data-q="10"]'); vic.click('#chestModal .slot[data-dir="out"]'); vic.wait_for_timeout(1000)
    assert sh() == 10, sh(); print('chest ok, shrimp back:', sh())
    # 3. remember me: reload auto-logs in; log out clears
    vic.reload(); vic.wait_for_function(ready, timeout=15000); vic.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }")
    assert vic.evaluate('window.__osd.name') == vname; print('auto-login ok')
    vic.click('#icoCfg'); vic.click('#sLogout'); vic.wait_for_selector('#u', timeout=8000); vic.wait_for_timeout(500)
    vic.reload(); vic.wait_for_timeout(1500)
    assert vic.evaluate("document.getElementById('login').style.display") != 'none' and not vic.evaluate('window.__osd.myId'), 'must stay logged out'
    print('logout ok; page errors:', errs); assert not errs
    b.close()
print('0.6.2 UI OK')
