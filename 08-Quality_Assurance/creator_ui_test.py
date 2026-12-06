"""Headless-Chrome test of build 0.9.0: character creator after account creation, and Poppy the Stylist. FRESH save dir."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; name = 'Kid' + str(int(time.time()) % 100000)
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    def page(n, create):
        pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.fill('#u', n); pg.fill('#pw', 'kidpass123'); pg.click('#bCreate' if create else '#bLogin' if pg.locator('#bLogin').count() else '#bCreate')
        pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000); return pg
    kid = page(name, True)
    kid.wait_for_selector('#creator', state='visible', timeout=10000); assert kid.inner_text('#cName') == name
    js = lambda pg, code: pg.evaluate(code)
    cats = js(kid, "[...document.querySelectorAll('#cTabs button')].map(b=>b.textContent)"); print('tabs:', cats); assert len(cats) == 7
    counts = {}
    for k in ['hs', 'hc', 'eye', 'skin', 'shirt', 'pants', 'shoes']:
        js(kid, f"document.querySelector('#cTabs [data-k=\"{k}\"]').click()"); counts[k] = js(kid, "document.querySelectorAll('#cOpts [data-i]').length")
        js(kid, "document.querySelectorAll('#cOpts [data-i]')[2].click()")
    print('options per tab:', counts); assert counts['hs'] >= 10 and all(v >= 12 for k, v in counts.items() if k != 'hs')
    js(kid, "document.querySelector('#cTabs [data-k=\"hs\"]').click()"); js(kid, "document.querySelectorAll('#cOpts [data-i]')[4].click()")
    kid.wait_for_timeout(500); kid.screenshot(path=f'{out}/c1_creator.png')
    js(kid, "document.getElementById('cOk').click()"); kid.wait_for_timeout(1500)
    assert not kid.is_visible('#creator'); look = js(kid, "window.__osd.players.get(window.__osd.myId).view.look"); print('saved look:', look)
    assert look and look['hs'] == 4 and look['hc'] == 2 and look['shoes'] == 2
    # another player sees it
    other = page('Pal' + name[3:], True); other.wait_for_selector('#creator', state='visible'); js(other, "document.getElementById('cOk').click()"); other.wait_for_timeout(1500)
    seen = js(other, f"[...window.__osd.players.values()].find(e => e.view.name === '{name}').view.look"); assert seen and seen['hs'] == 4, seen
    # relog keeps look and does not show creator again
    kid.close(); kid2 = page(name, False); kid2.wait_for_timeout(1500); assert not kid2.is_visible('#creator'); assert js(kid2, "window.__osd.players.get(window.__osd.myId).view.look")['hs'] == 4
    # Poppy: first talk shows her guide; "Change my look" opens the creator with Cancel available
    send = lambda o: kid2.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    pp = js(kid2, 'window.__osd.info.npcs.find(n => n.id === "stylist")')
    adm = page('Bender', True); adm.wait_for_selector('#creator', state='visible'); js(adm, "document.getElementById('cOk').click()")
    adm.evaluate("o => window.__osd.ws.send(JSON.stringify(o))", {'type': 'admin', 'line': f"tele {name} {pp['x']} {pp['y'] + 1}"}); kid2.wait_for_timeout(1200)
    send({'type': 'npc', 'id': 'stylist'}); kid2.wait_for_selector('#guideModal', state='visible', timeout=8000); assert 'Poppy' in kid2.inner_text('#guideBody')
    js(kid2, "document.getElementById('gLook').click()"); kid2.wait_for_selector('#creator', state='visible'); assert kid2.is_visible('#cCancel')
    js(kid2, "document.querySelector('#cTabs [data-k=\"hc\"]').click()"); js(kid2, "document.querySelectorAll('#cOpts [data-i]')[12].click()"); js(kid2, "document.getElementById('cOk').click()"); kid2.wait_for_timeout(1200)
    assert js(kid2, "window.__osd.players.get(window.__osd.myId).view.look")['hc'] == 12; kid2.screenshot(path=f'{out}/c2_poppy.png'); print('stylist ok')
    print('page errors:', errs); assert not errs
    b.close()
print('CREATOR UI OK')
