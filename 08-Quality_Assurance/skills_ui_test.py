"""Headless-Chrome test of build 0.7.0 (Ranged, Magic, Fletching, Crafting, Runecrafting) through the real UI. Run against a FRESH save dir."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (getattr(e, 'stack', '') or '')[:300])); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=15000); pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    send = lambda o: pg.evaluate('o => window.__osd.ws.send(JSON.stringify(o))', o)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(350))
    inv = lambda: pg.evaluate('window.__osd.me.inv.filter(Boolean).reduce((a,s)=>{a[s.id]=(a[s.id]||0)+s.qty;return a},{})')
    tab = lambda t: (pg.click(f'#tabs button[data-t="{t}"]'), pg.wait_for_timeout(300))
    assert pg.evaluate('Object.keys(window.__osd.info.defs.skills).length') == 18
    tab('skills'); txt = pg.inner_text('#panel'); [ (_ for _ in ()).throw(AssertionError(n)) for n in ['ranged','magic','fletching','crafting','runecrafting'] if pg.locator(f'#panel [data-s="{n}"]').count() != 1 ]
    pg.screenshot(path=f'{out}/s1_skills.png')
    # runecrafting at an altar
    al = pg.evaluate("window.__osd.info.altars.find(a => a.id === 'air')"); cmd(f"tele Bender {al['x']} {al['y'] + 2}"); cmd('give Bender rune_essence 6'); send({'type': 'altar', 'id': 'air'}); pg.wait_for_timeout(2500)
    print('after altar:', {k: v for k, v in inv().items() if 'rune' in k}); assert inv().get('air_rune') == 6 and not inv().get('rune_essence')
    pg.screenshot(path=f'{out}/s2_altars.png')
    # workbench: fletch a bow
    cmd('tele Bender 128 124'); cmd('give Bender logs 3')
    send({'type': 'equip', 'slot': pg.evaluate('window.__osd.me.inv.findIndex(s => s && s.id === "knife")')}); pg.wait_for_timeout(400)  # tools only work while equipped
    send({'type': 'craft', 'recipe': 'fletch_thorn_shortbow_u', 'count': 1}); pg.wait_for_timeout(2500); assert inv().get('thorn_shortbow_u') == 1
    send({'type': 'station', 'station': 'workbench'}); pg.wait_for_selector('#craftBody .recipe', timeout=6000); assert 'Workbench' in pg.inner_text('#craftBody'); pg.screenshot(path=f'{out}/s3_workbench.png'); pg.click('#craftModal .x')
    # gear + equip tab
    cmd('give Bender thorn_shortbow'); cmd('give Bender bronze_arrow 40'); cmd('give Bender leather_body'); cmd('give Bender leather_boots'); cmd('give Bender ring_of_gales'); cmd('give Bender amulet_of_embers'); cmd('give Bender staff_air')
    for it in ['thorn_shortbow', 'leather_body', 'leather_boots', 'ring_of_gales', 'amulet_of_embers']:
        send({'type': 'equip', 'slot': pg.evaluate('id => window.__osd.me.inv.findIndex(s => s && s.id === id)', it)}); pg.wait_for_timeout(250)
    tab('equipment'); t = pg.inner_text('#panel'); print(t.replace('\n', ' | ')[:300]); assert 'Thornwood shortbow' in t and 'Ring of Gales' in t and 'Ranged — Attack' in t
    pg.screenshot(path=f'{out}/s4_equipment.png')
    cmd('god')  # the boar fights below must not kill the tester
    # ranged combat on a boar
    boar = pg.evaluate("[...window.__osd.monsters.values()].find(m => m.def.id === 'thornhide_boar').id"); bx = pg.evaluate("[...window.__osd.monsters.values()].find(m => m.def.id === 'thornhide_boar').tx"); bz = pg.evaluate("[...window.__osd.monsters.values()].find(m => m.def.id === 'thornhide_boar').tz")
    cmd('setlevel Bender ranged 15'); cmd('setlevel Bender magic 5'); cmd(f'tele Bender {round(bx) + 4} {round(bz)}'); send({'type': 'attack', 'id': boar}); pg.wait_for_timeout(5000); pg.screenshot(path=f'{out}/s5_ranged.png')
    a0 = inv().get('bronze_arrow', 0); print('arrows left', a0); assert a0 < 40
    assert pg.evaluate("window.__osd.me.skills.ranged") > 0; send({'type': 'stop'})
    # magic tab, select spell, cast at boar
    cmd('give Bender air_rune 50'); tab('magic'); pg.screenshot(path=f'{out}/s6_magic.png'); pg.click('button[data-sp="wind_strike"]'); pg.wait_for_timeout(400)
    assert pg.evaluate('window.__osd.me.spell') == 'wind_strike'
    send({'type': 'unequip', 'slot': 'mainhand'}); pg.wait_for_timeout(300); send({'type': 'attack', 'id': boar}); pg.wait_for_timeout(5000); pg.screenshot(path=f'{out}/s7_magic_cast.png')
    assert pg.evaluate("window.__osd.me.skills.magic") > 0; send({'type': 'stop'})
    # enchant via UI: arm spell then click ring
    cmd('setlevel Bender magic 10'); cmd('give Bender sapphire_ring'); cmd('give Bender cosmic_rune 2'); cmd('give Bender water_rune 2')
    tab('magic'); pg.click('button[data-sp="enchant_sapphire"]'); pg.wait_for_timeout(300)
    idx = pg.evaluate("window.__osd.me.inv.findIndex(s => s && s.id === 'sapphire_ring')"); pg.click(f'#ig > div:nth-child({idx + 1})'); pg.wait_for_timeout(600)
    assert inv().get('ring_of_tides') == 1, inv(); print('enchant OK')
    print('page errors:', errs); assert not errs
    b.close()
print('SKILLS UI OK')
