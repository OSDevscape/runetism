"""Skill of the Week on the website (database mocked): home card top 3 -> top 10, winner banner, Competition page, Wiki > Competitions. Run from the repo root."""
import json, subprocess, time, sys
from playwright.sync_api import sync_playwright
ROOT = '/home/claude/OSDevscape-MMORPG'
want = json.loads(subprocess.check_output(['node', '-e', """
import('./03-Game_Servers/proto-server/src/competition.js').then(async (c) => { const d = JSON.parse(require('fs').readFileSync('06-Game_Data/config.json')); const ids = Object.keys(JSON.parse(require('fs').readFileSync('06-Game_Data/skills.json').toString()).reduce((o, s) => ({ ...o, [s.id]: 1 }), {}));
  const w = c.weekInfo(Date.now(), d.competition, ids); console.log(JSON.stringify({ skill: w.skill, week: w.week })); })"""], cwd=ROOT).decode())
NAMES = {s['id']: s['name'] for s in json.load(open(ROOT + '/06-Game_Data/skills.json'))}
TOP = [{'slug': f'hero{i}', 'name': f'Hero{i}', 'gained': 100000 - i * 1000} for i in range(10)]
WIN = [{'week': want['week'] - 1, 'slug': 'champ', 'name': 'Champ', 'skill': 'mining', 'gained': 55555}, {'week': want['week'] - 2, 'slug': 'old', 'name': 'OldKing', 'skill': 'blade', 'gained': 4444}]
seen = []
def route(r):
    u = r.request.url
    if u.endswith('config.js') or 'config.js?' in u: return r.fulfill(body="window.RUNETISM={supabaseUrl:'http://mock.test',anonKey:'eyJmock'};", content_type='application/javascript')
    if 'mock.test' in u:
        seen.append(u); body = []
        if 'comp_scores?week=eq.' in u: body = TOP
        elif 'comp_scores?week=lt.' in u: body = WIN[:1] if 'limit=1&' in u else WIN
        return r.fulfill(body=json.dumps(body), content_type='application/json', headers={'access-control-allow-origin': '*'})
    r.continue_()
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], cwd=ROOT); time.sleep(1.5)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox']); errs = []
    pg = b.new_page(viewport={'width': 1100, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/*', route)
    pg.goto('http://localhost:8090/#/'); pg.wait_for_selector('#sotw .sotw', timeout=15000); pg.wait_for_selector('#sotw .sotwt', timeout=8000)
    name = NAMES[want['skill']]; t = pg.inner_text('#sotw'); print(t.replace('\n', ' | '))
    assert f'Skill of the Week: {name}' in t and 'Ends in' in t and 'Hero0' in t and 'Hero2' in t and 'Hero3' not in t, t
    assert pg.locator('#sotw tr').count() == 3
    first = pg.locator('#sotw .sotwt tr').first.inner_text(); assert '+100,000 XP' in first, first
    pg.click('#sotw .sotwh'); pg.wait_for_timeout(300); assert pg.locator('#sotw tr').count() == 10 and 'Hero9' in pg.inner_text('#sotw'); assert 'tap to close' in pg.inner_text('#sotw')
    pg.click('#sotw .sotwh'); pg.wait_for_timeout(300); assert pg.locator('#sotw tr').count() == 3
    pg.click('#sotw .sotwt a >> nth=0'); pg.wait_for_function("location.hash === '#/p/hero0'"); pg.goto('http://localhost:8090/#/'); pg.wait_for_selector('#sotw .sotwt')
    assert pg.locator('#sotw tr').count() == 3, 'clicking a player name does not open the drop-down'
    pg.wait_for_selector('.sotwban', timeout=5000); bt = pg.inner_text('.sotwban'); print(bt); assert 'Champ' in bt and 'Mining' in bt and '55,555' in bt
    assert pg.evaluate("document.getElementById('sotwban').getBoundingClientRect().top < document.querySelector('.tabs').getBoundingClientRect().top"), 'banner is above the home tabs'
    e1 = pg.inner_text('#sotw [data-end]'); pg.wait_for_timeout(2200); assert pg.inner_text('#sotw [data-end]') != e1, 'countdown ticks'
    pg.screenshot(path='/tmp/sotw_home.png')
    pg.goto('http://localhost:8090/#/competition'); pg.wait_for_selector('#sotwPast tr', timeout=8000); t = pg.inner_text('#app'); print(t.replace('\n', ' | ')[:300])
    assert name in t and 'Hero9' in t and 'Champ' in t and 'OldKing' in t and '11:59 pm' in t
    pg.goto('http://localhost:8090/#/wiki'); pg.wait_for_selector('.wcard'); pg.click('#wikiburger'); assert 'Competitions' in pg.inner_text('#wikimenu'); pg.click('[data-wt=competitions]'); pg.wait_for_selector('#compLeft')
    t = pg.inner_text('#app'); assert 'How it works' in t and name in t and 'Everyone is in' in t and '11:59 pm' in t and 'still waiting' in t, t
    l1 = pg.inner_text('#compLeft'); assert 'd ' in l1 and 'h ' in l1 and 's' in l1, l1; pg.wait_for_timeout(2200); assert pg.inner_text('#compLeft') != l1, 'wiki countdown ticks'
    pg.screenshot(path='/tmp/sotw_wiki.png')
    print('errors', errs); assert not errs; b.close()
  print('SOTW WEBSITE OK')
finally: srv.terminate()
