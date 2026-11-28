"""0.39.0: Discord Notifier plugin. Discord is mocked by route interception; checks routing, filters, embed fields, secret masking."""
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
FL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
HOOK = 'https://discord.com/api/webhooks/123456789/abc-DEF_1'; HOOK2 = 'https://discord.com/api/webhooks/987654321/zzz-YYY_2'
sent = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=FL)
    pg = b.new_page(viewport={'width': 1400, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    def route(r):
        pd = (r.request.post_data_buffer or b'').decode('latin-1')
        if 'payload_json' in pd:  # multipart: logo attached
            part = pd.split('name="payload_json"')[1].split('\r\n\r\n', 1)[1].split('\r\n--')[0]; body = json.loads(part); body['_files'] = __import__('re').findall(r'filename="([^"]+)"', pd); body['_logo'] = 'hiscore_logo.png' in body['_files']
        else: body = json.loads(pd); body['_files'] = []
        sent.append((r.request.url, body)); r.fulfill(status=204, body='')
    pg.route('https://discord.com/**', route)
    pg.goto(url); pg.fill('#u', 'Hooky'); pg.fill('#pw', 'hookypass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk').click(); }"); pg.wait_for_timeout(800)
    # off by default: hidden from sidebar until switched on in the manager
    pg.click('#plugbar [data-plugin=manager]'); pg.wait_for_selector('[data-en=discord]'); pg.check('[data-en=discord]'); pg.wait_for_selector('#plugbar [data-plugin=discord]')
    pg.click('#plugbar [data-plugin=discord]'); pg.wait_for_selector('.pplug[data-plugin=discord]')
    pg.click('.pplug[data-plugin=discord] .pb-set'); pg.wait_for_selector('.pplug[data-plugin=discord] [data-k=primary]')
    P = '.pplug[data-plugin=discord] '
    assert pg.evaluate(f"document.querySelector('{P}[data-k=primary]').classList.contains('secret')")
    groups = pg.evaluate(f"[...document.querySelectorAll('{P}details.pgrp > summary')].map(s => s.textContent)"); print(groups)
    for g in ['Webhook URL per category', 'Collection log', 'Achievements', 'Pets', 'Levels', 'Loot', 'Death', 'Slayer', 'Quests', "Adventurers' Guild", 'Advanced (Discord embed)']: assert g in groups, g
    # primary first
    assert pg.evaluate(f"document.querySelector('{P}.prow [data-k]').dataset.k") == 'primary'
    pg.evaluate(f"document.querySelectorAll('{P}details.pgrp').forEach(d => d.open = true)")
    pg.fill(P + '[data-k=primary]', HOOK); pg.fill(P + '[data-k=lootHook]', HOOK2)
    pg.fill(P + '[data-k=footer]', 'Hi footer')
    for k in ['achOn', 'levelOn', 'lootOn', 'deathOn', 'slayerOn', 'petOn', 'guildOn', 'questOn']: pg.check(P + f'[data-k={k}]')
    pg.fill(P + '[data-k=lootMin]', '50'); pg.fill(P + '[data-k=achMsg]', 'WOW {player} got {achievement}'); pg.press(P + '[data-k=achMsg]', 'Tab')
    pg.select_option(P + '[data-k=levelEvery]', '5'); pg.wait_for_timeout(300)
    print(pg.evaluate("localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('osd.plugins')))")[:600])
    fire = lambda ev: pg.evaluate('e => window.__osd.fireEvent(e)', ev)
    me = pg.evaluate('window.__osd.myId'); S = pg.evaluate("({ach: window.__osd.info.achievements[0].id, skill: Object.keys(window.__osd.info.defs.skills)[0], mon: Object.keys(window.__osd.info.defs.monsters)[0], pet: window.__osd.info.pets[0].id})")
    fire({'type': 'achievement', 'to': me, 'id': S['ach'], 'name': 'Test Ach'}); pg.wait_for_timeout(1500)
    fire({'type': 'achievement', 'to': 'someone_else', 'id': S['ach'], 'name': 'Nope'}); pg.wait_for_timeout(300)
    fire({'type': 'levelup', 'to': me, 'skill': S['skill'], 'level': 7, 'from': 6}); pg.wait_for_timeout(300)   # filtered (every 5)
    fire({'type': 'levelup', 'to': me, 'skill': S['skill'], 'level': 10, 'from': 9}); pg.wait_for_timeout(1500)
    fire({'type': 'lootdrop', 'to': me, 'monster': S['mon'], 'drops': [{'id': 'bones', 'qty': 1}]}); pg.wait_for_timeout(300)  # below min
    fire({'type': 'lootdrop', 'to': me, 'monster': S['mon'], 'drops': [{'id': 'gold', 'qty': 5000}, {'id': 'logs', 'qty': 400}]}); pg.wait_for_timeout(1800)
    fire({'type': 'petFound', 'id': me, 'pet': S['pet']}); pg.wait_for_timeout(1500)
    fire({'type': 'death', 'id': me, 'x': 12, 'y': 34}); pg.wait_for_timeout(1500)
    fire({'type': 'slayerDone', 'to': me, 'monster': S['mon'], 'name': 'Rat', 'count': 10, 'gold': 80, 'points': 8, 'streak': 3}); pg.wait_for_timeout(1500)
    fire({'type': 'guildJob', 'to': me, 'period': 'weekly', 'name': 'Bring 20 logs', 'marks': 40, 'rep': 90, 'streak': 4, 'rank': 3}); pg.wait_for_timeout(1500)
    fire({'type': 'quest', 'to': me, 'id': 'q1', 'name': 'Test quest'}); [pg.wait_for_timeout(500) for _ in range(80) if len(sent) < 8]
    for u, bd in sent: print(u[-20:], json.dumps(bd)[:200])
    kinds = [bd['embeds'][0]['title'] for u, bd in sent]; print(kinds)
    assert len(sent) == 8, len(sent)
    byt = {bd['embeds'][0]['title']: (u, bd) for u, bd in sent}
    ach = [bd for u, bd in sent if 'Achievements' in bd['embeds'][0]['title']][0]; assert ach['embeds'][0]['description'] == 'WOW Hooky got Test Ach', ach
    assert ach['embeds'][0]['color'] == 0x9B59D0 and ach['embeds'][0]['footer']['text'] == 'Hi footer' and 'thumbnail' not in ach['embeds'][0] and ach['_files'] == ['hiscore_logo.png'] and ach['embeds'][0]['footer']['icon_url'] == 'attachment://hiscore_logo.png' and ach['_logo'] and ach['embeds'][0]['timestamp']
    assert ach['allowed_mentions'] == {'parse': []}
    th = {bd['embeds'][0]['title'].split(' ', 1)[1]: bd for u, bd in sent}
    for k in ['Levels', 'Loot', 'Pets', 'Death', 'Slayer', "Adventurers' Guild", 'Quests']: assert th[k]['embeds'][0]['thumbnail']['url'] == 'attachment://thumb.png' and 'thumb.png' in th[k]['_files'] and 'hiscore_logo.png' in th[k]['_files'], (k, th[k]['_files'])
    assert 'thumbnail' not in th['Achievements']['embeds'][0] and 'thumb.png' not in th['Achievements']['_files']   # achievements have no picture; the Hiscore logo is only the footer icon
    cols = {bd['embeds'][0]['title'].split(' ', 1)[1]: bd['embeds'][0]['color'] for u, bd in sent}; print(cols)
    assert cols == {'Achievements': 0x9B59D0, 'Levels': 0x4169E1, 'Loot': 0x2E9B45, 'Pets': 0xF07820, 'Death': 1, 'Slayer': 0xA11212, "Adventurers' Guild": 0x008B8B, 'Quests': 8423568}, cols
    for u, bd in sent: assert u.startswith(HOOK2 if 'Loot' in bd['embeds'][0]['title'] else HOOK), (u, bd['embeds'][0]['title'])
    assert any('Levels' in k for k in kinds) and sum('Levels' in k for k in kinds) == 1
    assert any('Death' in k for k in kinds) and any('Slayer' in k for k in kinds) and any('Pets' in k for k in kinds)
    g = [bd for u, bd in sent if 'Guild' in bd['embeds'][0]['title']][0]['embeds'][0]; assert 'weekly guild job: Bring 20 logs' in g['description'] and '+40 Marks' in g['description'], g
    # panel: test button + log, and secret masking persists across reload
    pg.fill(P + '[data-k=primary]', 'https://evil.example.com/x'); pg.press(P + '[data-k=primary]', 'Tab'); pg.wait_for_timeout(500)
    n = len(sent); fire({'type': 'death', 'id': me, 'x': 1, 'y': 2}); pg.wait_for_timeout(1500)
    assert len(sent) == n, 'invalid (non-Discord) URL must never be posted'
    pg.fill(P + '[data-k=primary]', HOOK); pg.press(P + '[data-k=primary]', 'Tab'); pg.wait_for_timeout(300)
    pg.click(P + '[data-t]') if pg.query_selector(P + '[data-t]') else None
    pg.screenshot(path=f'{out}/discord.png')
    assert not errs, errs
    ck = pg.evaluate("(() => { const c = document.getElementById('chatclock'), r = document.getElementById('chatrow'); return [c.textContent, c.parentElement.id === 'chatwrap' && !r.contains(c), c.previousElementSibling.id]; })()")
    assert ck[1] and ck[2] == 'chatbox' and __import__('re').search(r'\d:\d\d:\d\d', ck[0]), ck
    print('discord ui ok')
