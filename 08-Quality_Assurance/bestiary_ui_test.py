"""0.29 Bestiary: unknown monsters show a big ? and a blank entry; a monster you have killed shows its picture, stats, strengths and weaknesses.
FRESH save dir: python3 bestiary_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=60000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    pg.wait_for_timeout(500); pg.click('#tabs button[data-t=bestiary]'); pg.wait_for_timeout(600)
    assert pg.is_visible('#beastModal'); t = pg.inner_text('#beastModal'); print(t[:80].replace('\n', ' | ')); assert '0 /' in t and '???' in t and pg.is_visible('.bpic.unk')
    pg.screenshot(path=f'{out}/b_unknown.png')
    pg.click('#beastX'); assert not pg.is_visible('#beastModal')
    # pretend a kill (the server records it): use the admin spawn + god-free kill is slow, so ask the server to mark via the real path: kill a skitter with admin help
    pg.evaluate("o => window.__osd.ws.send(JSON.stringify(o))", {'type': 'admin', 'line': 'god'}); pg.wait_for_timeout(500)
    pg.evaluate("o => window.__osd.ws.send(JSON.stringify(o))", {'type': 'admin', 'line': 'tele Bender 150 160'}); pg.wait_for_timeout(800)
    pg.evaluate("o => window.__osd.ws.send(JSON.stringify(o))", {'type': 'admin', 'line': 'tele Bender 150 190'}); pg.wait_for_timeout(800)
    pg.evaluate("o => window.__osd.ws.send(JSON.stringify(o))", {'type': 'admin', 'line': 'spawn marsh_skitter 1'}); pg.wait_for_timeout(1200)
    m = pg.evaluate("(() => { const mo = [...window.__osd.monsters.entries()].find(([id, e]) => e.view.def === 'marsh_skitter'); return mo ? { id: mo[0] } : null; })()"); print('skitter', m); assert m
    pg.evaluate("o => window.__osd.ws.send(JSON.stringify(o))", {'type': 'attack', 'id': m['id']})
    pg.wait_for_function("Object.values(window.__osd.me.mons || {}).some(x => x.kc > 0)", timeout=40000)
    pg.click('#tabs button[data-t=bestiary]'); pg.wait_for_timeout(800); pg.click('#beastModal [data-b=marsh_skitter]'); pg.wait_for_timeout(300); t = pg.inner_text('#beastModal'); print(t.replace('\n', ' | ')[:300])
    assert 'Marsh Skitter' in t and 'Strengths' in t and 'Weaknesses' in t and 'Hitpoints' in t and '1 /' in t
    assert pg.is_visible('.bpic img'); pg.screenshot(path=f'{out}/b_known.png')
    assert not errs, errs[:5]; print('bestiary ui ok'); b.close()
