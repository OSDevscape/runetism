"""Quest helper: dock list (one row), opening a quest pops its info box, tick box toggles it, box is click-through. Run against a FRESH save dir."""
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
    pg.wait_for_timeout(1500); cmd('give Bender quiver_1'); cmd('give Bender bronze_arrow 25')
    print('inv', pg.evaluate('window.__osd.me.inv.filter(Boolean).map(s=>s.id+":"+s.qty)'))
    pg.wait_for_timeout(1500)
    cmd = lambda l: (send({'type': 'admin', 'line': l}), pg.wait_for_timeout(500))
    # no box until the quest is opened in the dock
    assert pg.locator('.pover[data-plugin="quests:quest"]').count() == 0
    pg.click('#plugbar [data-plugin=quests]'); pg.wait_for_selector('.pplug[data-plugin=quests] .qrow2', timeout=8000)
    rows = pg.locator('.pplug[data-plugin=quests] .qrow2'); assert rows.count() == 59 and rows.first.inner_text().strip().startswith('Friendly Faces') and rows.nth(1).inner_text().strip().startswith('Tools of the Trade') and pg.locator('.pplug[data-plugin=quests] details.qgrp').count() == 15, rows.first.inner_text()
    assert pg.locator('.pover[data-plugin="quests:quest"]').count() == 0, 'listing alone shows no box'
    rows.first.click(); pg.wait_for_selector('.pplug[data-plugin=quests] [data-track]', timeout=5000)
    t = pg.inner_text('.pplug[data-plugin=quests]'); assert 'Meet Zephyr the Rune Mage' in t and 'Show info box' in t, t
    pg.wait_for_selector('.pover[data-plugin="quests:quest"]', timeout=5000); assert 'Talk to Marla Quillfeather to start' in pg.inner_text('.pover[data-plugin="quests:quest"]')
    # click-through: the box does not catch the mouse
    assert pg.evaluate("getComputedStyle(document.querySelector('.pover[data-plugin=\"quests:quest\"]')).pointerEvents") == 'none'
    pg.screenshot(path=f'{out}/quest_dock.png')
    # the tick box turns the info box off and on
    pg.uncheck('.pplug[data-plugin=quests] [data-track]'); pg.wait_for_timeout(500); assert pg.locator('.pover[data-plugin="quests:quest"]').count() == 0
    pg.check('.pplug[data-plugin=quests] [data-track]'); pg.wait_for_selector('.pover[data-plugin="quests:quest"]', timeout=5000)
    # back to the list, then play the quest: the box ticks Guild Masters off
    pg.click('.pplug[data-plugin=quests] [data-back]'); pg.wait_for_selector('.pplug[data-plugin=quests] .qrow2')
    cmd('tele Bender 124 131'); send({'type': 'talk'}); pg.wait_for_selector('#qGo'); pg.click('#qGo'); pg.wait_for_timeout(900)
    pg.evaluate("document.getElementById('questModal').style.display='none'")
    pg.wait_for_function("document.querySelector('.pover[data-plugin=\"quests:quest\"]') && document.querySelector('.pover[data-plugin=\"quests:quest\"]').innerText.includes('Meet Zephyr the Rune Mage')", timeout=8000)
    mage = pg.evaluate('window.__osd.info.npcs.find(n => n.id === "mage")')
    cmd(f"tele Bender {mage['x']} {mage['y'] + 1}"); send({'type': 'npc', 'id': 'mage'}); pg.wait_for_timeout(1500)
    pg.evaluate("for (const id of ['guideModal','npcModal']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }")
    pg.wait_for_function("document.querySelector('.pover[data-plugin=\"quests:quest\"]').innerText.includes('☑ Meet Zephyr the Rune Mage') && document.querySelector('.pover[data-plugin=\"quests:quest\"]').innerText.includes('1 / 14')", timeout=8000)
    pg.screenshot(path=f'{out}/questbox.png'); print('page errors:', errs); assert not errs; b.close()
