"""Mod tab: silver icon, mod-only tools, no Admin icon for mods; every sidebar panel fits the screen (1280x720 and 1024x600)."""
import sys, time
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; mname = 'Modo' + str(int(time.time()) % 100000)
A = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    def page(name, vp=(1280, 720), create=True):
        pg = b.new_page(viewport={'width': vp[0], 'height': vp[1]}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.fill('#u', name); pg.fill('#pw', 'smokepass1'); pg.click('#bCreate' if create else '#bLogin')
        pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000)
        pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); return pg
    m0 = page(mname); m0.close()
    adm = page('Bender'); adm.click('#icoAdmin'); adm.fill('#aT', mname); adm.evaluate("() => window.__osd && 0")
    adm.fill('#chatin', f'/setrole {mname} mod'); adm.press('#chatin', 'Enter'); adm.wait_for_timeout(800)
    mod = page(mname, create=False); mod.wait_for_timeout(1000)
    assert mod.evaluate('window.__osd.role') == 'mod'
    assert mod.is_visible('#icoMod') and not mod.locator('#icoAdmin').count(), 'mod sees Mod icon only'
    mod.click('#icoMod'); mod.wait_for_timeout(300)
    t = mod.inner_text('#panel'); assert 'Moderator' in t, t
    assert mod.locator('#panel button[data-c^="kick"]').count() == 1
    for bad in ('setlevel', 'give', 'spawn', 'announce', 'ban', 'role', 'tele'):
        assert mod.locator(f'#panel button[data-c^="{bad} "]').count() == 0, bad
    mod.fill('#chatin', '/setlevel Bender blade 99'); mod.press('#chatin', 'Enter'); mod.wait_for_timeout(600)
    mod.screenshot(path=f'{out}/m1_mod_panel.png')
    assert not adm.locator('#icoMod').count() and adm.is_visible('#icoAdmin')
    mod.close()
    for vp in ((1280, 720), (1024, 600)):
        pg = adm; pg.set_viewport_size({'width': vp[0], 'height': vp[1]}); pg.wait_for_timeout(300)
        for tab in ('inventory', 'equipment', 'skills', 'combat', 'magic', 'journal', 'settings'):
            pg.click(f'.ti[data-t="{tab}"]'); pg.wait_for_timeout(250)
            r = pg.evaluate("() => { const e = document.getElementById('side').getBoundingClientRect(); return [e.bottom, innerHeight]; }")
            assert r[0] <= r[1] + 1, (vp, tab, r)
            if tab in ('skills','journal'): pg.screenshot(path=f'{out}/m2_{vp[1]}_{tab}.png')
    print('page errors:', errs); assert not errs
    b.close()
print('MOD PANEL UI OK')
