"""Website: Top adventurers on the home page; pets + Adventurers' Guild on the player page (database is mocked). Run from the repo root."""
import json, subprocess, time, sys
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2)
P = {'slug': 'bender', 'name': 'Bender', 'public': True, 'online': False, 'last_seen': None, 'combat': 12, 'total_level': 100, 'total_xp': 5000, 'play_ms': 3600000, 'look': None,
     'equip': {'pet': 'rocky', 'mainhand': 'iron_sword'}, 'inv': {'iron_sword': 2, 'logs': 40}, 'quests': {'points': 0, 'list': [{'id': 'friendly_faces', 'name': 'Friendly Faces', 'state': 1, 'met': 2, 'total': 14, 'who': ['Zephyr the Rune Mage', 'Brokk the Mining Dwarf']}]}, 'pets': ['rocky', 'mp_marsh_skitter'], 'pet_count': 2, 'guild_rank': 12, 'guild_xp': 3600, 'guild': {'daily': {'done': 14, 'best': 5, 'streak': 3}, 'weekly': {'done': 2, 'best': 2, 'streak': 2}, 'monthly': {'done': 0, 'best': 0, 'streak': 0}}}
def route(r):
    u = r.request.url
    if u.endswith('config.js') or 'config.js?' in u: return r.fulfill(body="window.RUNETISM={supabaseUrl:'http://mock.test',anonKey:'eyJmock'};", content_type='application/javascript')
    if 'mock.test' in u:
        body = [P] if ('players' in u and 'select=*' not in u and 'slug=eq' not in u) else [P] if 'slug=eq' in u else []
        if 'player_' in u or 'rpc/' in u: body = []
        if 'player_skills?player=' in u: body = [{'skill': 'blade', 'level': 30, 'xp': 13363}, {'skill': 'mining', 'level': 50, 'xp': 101333}]
        elif 'player_skills?select=skill,xp' in u: body = [{'skill': 'blade', 'xp': 99999}, {'skill': 'blade', 'xp': 13363}, {'skill': 'blade', 'xp': 5}]
        return r.fulfill(body=json.dumps(body), content_type='application/json', headers={'access-control-allow-origin': '*'})
    r.continue_()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1100, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/*', route)
        pg.goto('http://localhost:8090/'); pg.wait_for_selector('#ga table', timeout=30000)
        t = pg.inner_text('#ga'); assert 'Bender' in t and 'Rank 12' in t, t; pg.screenshot(path='/tmp/out26/web_home.png')
        pg.goto('http://localhost:8090/#/p/bender'); pg.wait_for_selector('#gld', state='attached', timeout=30000); pg.wait_for_function("performance.getEntriesByType('resource').some(r => /art\\/hero\\/.*\\.glb/.test(r.name)) && performance.getEntriesByType('resource').some(r => /art\\/pets\\/.*\\.glb/.test(r.name))", timeout=60000); pg.wait_for_timeout(2500); pg.locator('#pt').screenshot(path='/tmp/out26/web_portrait.png'); assert not pg.is_visible('#gld') and not pg.is_visible('#pets'), 'sections start collapsed'; pg.click('summary:has-text("Adventurers")'); pg.click('summary:has-text("Pets")'); pg.wait_for_selector('#gld table', timeout=30000); pg.wait_for_selector('#pets .pet img', timeout=40000); assert pg.locator('#pets .pcat').count() == 2
        g = pg.inner_text('#gld'); assert 'Rank 12' in g and 'Daily' in g and '14' in g, g
        assert pg.locator('#pets .pet').count() == 2 and pg.locator('#pets .pet.off').count() == 0 and pg.locator('#pets .pcat').count() == 2, 'only owned pets listed, both sections kept'; t = pg.text_content('#eqg'); assert 'Pet with them' in t and 'Pets (' not in t, t
        order = pg.evaluate("[...document.querySelectorAll('#app > .card')].map(c => ((c.querySelector('h2,summary') || {textContent: ''}).textContent.trim().split(' ')[0]))"); print(order)
        assert order[1:7] == ['Skills', 'Equipped', "Adventurers'", 'Pets', 'Monsters', 'Accomplishments'], order; pg.click('summary:has-text("Accomplishments")'); pg.click('#acp [data-at=q]'); qt = pg.inner_text('#app'); assert 'Friendly Faces' in qt and 'Met 2 of 14' in qt and 'Zephyr' in qt, qt[:400]
        pg.wait_for_selector('.skt'); assert pg.locator('.skt').count() == 18
        pg.wait_for_function("document.querySelector('.skt[data-s=blade] em').textContent === '#2'")
        pg.click('.skt[data-s=blade]'); pg.wait_for_selector('.sheet'); st = pg.inner_text('.sheet'); assert 'ROAD TO 99' not in st and 'Level progress' in st and '% to 99' in st and 'Total XP' in st and '#2' in st and 'To next lvl' in st, st
        print('ring', pg.inner_text('.ring')); pg.wait_for_timeout(600); pg.screenshot(path='/tmp/out26/web_sheet.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(400); assert pg.locator('.sheet').count() == 0
        pg.click('summary:has-text("Equipped")'); pg.click('.eqs:not(.empty)'); pg.wait_for_selector('.sheet'); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/out26/web_item.png'); st = pg.inner_text('.sheet'); print(st.replace('\n', ' | ')[:300])
        assert 'In pack' in st and 'Total owned' in st and 'Marla pays' in st and 'High Alchemy' in st and 'Shop price' not in st and 'DESCRIPTION' in st and 'Total (Marla)' in st and 'LEVEL REQUIREMENT' in st, st
        pg.mouse.click(5, 5); pg.wait_for_timeout(400); assert pg.locator('.sheet').count() == 0, 'closes on outside click'
        pg.click('.eqs:not(.empty)'); pg.wait_for_selector('.sheet'); pg.click('.shx'); pg.wait_for_timeout(450); assert pg.locator('.sheet').count() == 0, 'closes on the X'
        pg.click('.eqs:not(.empty)'); pg.wait_for_selector('.sheet'); pg.go_back(); pg.wait_for_timeout(450); assert pg.locator('.sheet').count() == 0 and '/p/bender' in pg.url, 'closes on Back and stays on the page'
        pg.screenshot(path='/tmp/out26/web_player.png', full_page=True); print('errors', errs); assert not [e for e in errs if 'mock' not in e]
        print('WEBSITE PLAYER OK')
finally:
    srv.terminate()
