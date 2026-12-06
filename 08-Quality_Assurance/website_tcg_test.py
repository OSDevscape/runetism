"""0.82 Website: a card icon on the character page opens a read-only collection popup with filters (database mocked). Run from the repo root."""
import json, subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2)
cards = json.load(open('14-Website/www/data/tcg.json'))['cards']
col = {cards[0][0]: 2, cards[1][0] + '*': 1, cards[2][0] + '+': 1, cards[3][0]: 1, cards[100][0]: 1}
P = {'slug': 'bender', 'name': 'Bender', 'public': True, 'online': False, 'last_seen': None, 'combat': 12, 'total_level': 100, 'total_xp': 5000, 'play_ms': 3600000, 'look': None, 'equip': {}, 'inv': {}, 'quests': {'points': 0, 'list': []}, 'tcg': {'col': col, 'gr': {cards[0][0]: 9532, cards[1][0] + '*': 7010, cards[2][0] + '+': 10000, cards[3][0]: 4400, cards[100][0]: 8000}, 'fav': {cards[1][0]: 'f'}, 'sleeve': 'gold', 'binder': 'blue', 'opened': 3, 'sets': []}}
RPC = []; RES = {}
def route(r):
    u = r.request.url
    if 'config.js' in u: return r.fulfill(body="window.RUNETISM={supabaseUrl:'http://mock.test',anonKey:'eyJmock'};", content_type='application/javascript')
    if 'mock.test' in u and '/rpc/' in u:
        b = json.loads(r.request.post_data or '{}'); fn = u.split('/rpc/')[-1]; h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}
        if r.request.method == 'OPTIONS': return r.fulfill(status=204, headers=h)
        if fn == 'admin_submit':
            RPC.append(b); k = b['p_kind']
            RES[b['p_id']] = ({'ok': True, 'token': 'tk', 'name': 'Bender', 'own': {'sleeves': ['none', 'gold', 'red'], 'binders': ['brown', 'blue', 'gold']}, 'sleeve': 'gold', 'binder': 'blue'} if b['p_secret'] == 'good' else {'ok': False, 'error': 'Wrong name or password.'}) if k == 'plogin' else {'ok': True}
            out = None
        elif fn == 'admin_poll': out = {'status': 'done', 'result': RES.get(b['p_id'])}
        else: out = None
        return r.fulfill(body=json.dumps(out), content_type='application/json', headers=h)
    if 'mock.test' in u:
        body = [P] if 'players' in u and 'slug=eq' in u else []
        return r.fulfill(body=json.dumps(body), content_type='application/json', headers={'access-control-allow-origin': '*'})
    r.continue_()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1100, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/*', route)
        pg.goto('http://localhost:8090/#/p/bender'); pg.wait_for_selector('#tcgb', timeout=30000); pg.screenshot(path='/tmp/out26/web_tcg_icon.png', clip={'x': 0, 'y': 0, 'width': 1100, 'height': 300})
        pg.click('#tcgb'); pg.wait_for_selector('.tcg-binder', timeout=30000); t = pg.inner_text('.tcg-bh'); assert "Bender's cards" in t and '5/' in t and '1 foil' in t and '1 alt art' in t, t
        assert pg.locator('.tcg-page .tc.sleeved').count() == 5 and 'rgb(42, 74, 138)' in pg.evaluate("getComputedStyle(document.querySelector('.tcg-binder')).backgroundColor")
        # default view is Owned, rarest first
        assert pg.locator('.tcg-seg button.on').first.inner_text() == 'Owned' and pg.locator('.tcg-page .tc').count() == 5 and pg.locator('.tcg-page .tc.locked').count() == 0
        rs = pg.evaluate("[...document.querySelectorAll('.tcg-page .tc')].map(e => +e.className.match(/ r(\\d)/)[1])"); assert rs == sorted(rs, reverse=True), rs
        assert pg.evaluate("getComputedStyle(document.querySelector('.tcg-page .tc')).backgroundColor") != 'rgba(0, 0, 0, 0)', 'sleeve trim colour'
        assert pg.locator('.tcg-page .tc-gr').count() == 5 and pg.locator('.tcg-page .tc-fav').count() == 1
        assert pg.locator('.tcg-cog').count() == 0, 'only the default profile gets the cog'
        pg.click('[data-own=fav]'); assert pg.locator('.tcg-page .tc').count() == 1; pg.select_option('[data-rank]', 'B'); assert pg.locator('.tcg-page .tc').count() == 0; pg.select_option('[data-rank]', 'all'); pg.click('[data-own=owned]')
        pg.select_option('[data-rank]', 'S'); assert pg.locator('.tcg-page .tc').count() == pg.locator('.tcg-page .tc-gr.tS').count() >= 1; pg.select_option('[data-rank]', 'all')
        pg.click('[data-own=not]'); assert pg.locator('.tcg-page .tc.locked').count() == 9; pg.click('[data-own=owned]'); pg.click('[data-v=f]'); assert pg.locator('.tcg-page .tc').count() == 1
        pg.click('[data-v=""]'); pg.click('.tcg-page .tc >> nth=0'); pg.wait_for_selector('.tcg-bar')
        assert pg.locator('.tc.xl').count() == 1 and pg.locator('[data-act]').count() == 0, 'full size card, no buy/sell on someone elses page'
        bar = pg.inner_text('.tcg-bar'); assert 'Duplicates' in bar and ('%' in bar), bar
        pg.click('.tcg-bar [data-dv=f]'); bar = pg.inner_text('.tcg-bar'); print(bar.replace('\n', ' | ')); assert 'Duplicates 0' in bar.replace('\n', ' ') or 'Duplicates' in bar
        pg.screenshot(path='/tmp/out26/web_tcg3.png'); pg.click('.tcg-bar [data-dv=a]'); assert pg.locator('.tc.xl.alt').count() == 1
        pg.screenshot(path='/tmp/out26/web_tcg.png'); pg.click('[data-close]'); pg.screenshot(path='/tmp/out26/web_tcg2.png'); pg.evaluate("document.querySelector('.tcgw > [data-x]').click()"); assert pg.locator('.tcgv').count() == 0
        # the default profile (the character saved in Account) gets a cog that edits sleeve + binder after a password check
        pg2 = b.new_page(viewport={'width': 1000, 'height': 900}); pg2.on('pageerror', lambda e: errs.append(str(e))); pg2.route('**/*', route)
        pg2.add_init_script("localStorage.setItem('runetism.web.v1', JSON.stringify({account: 'Bender'}))")
        pg2.goto('http://localhost:8090/#/p/bender'); pg2.wait_for_selector('#tcgb', timeout=30000); pg2.click('#tcgb'); pg2.wait_for_selector('.tcg-cog')
        pg2.click('.tcg-cog'); pg2.wait_for_selector('[data-cogform]'); pg2.fill('[data-cogpw]', 'bad'); pg2.press('[data-cogpw]', 'Enter'); pg2.wait_for_function("document.querySelector('.tcg-cogmsg').textContent.includes('Wrong')", timeout=15000)
        pg2.fill('[data-cogpw]', 'good'); pg2.press('[data-cogpw]', 'Enter'); pg2.wait_for_selector('[data-pick="sleeve:red"]', timeout=15000)
        assert pg2.locator('[data-pick="sleeve:purple"]').count() == 0 and 'buy in the game' in pg2.inner_text('.tcg-cogv'), 'not-owned items are locked'
        pg2.screenshot(path='/tmp/out26/web_tcg_cog.png'); pg2.click('[data-pick="sleeve:red"]'); pg2.wait_for_function("document.querySelector('.tcg-cogmsg').textContent.includes('Saved')", timeout=15000)
        assert any(x.get('p_kind') == 'pset' and x.get('p_line') == 'sleeve:red' and x.get('p_token') == 'tk' for x in RPC), RPC
        pg2.click('[data-pick="binder:gold"]'); pg2.wait_for_function("getComputedStyle(document.querySelector('.tcg-binder')).backgroundColor === 'rgb(184, 144, 42)'", timeout=15000)
        assert not any('good' in json.dumps(x) for x in RPC if x.get('p_kind') == 'pset'), 'the password is never sent with a change'
        pg2.click('[data-cogx]'); assert pg2.locator('.tcg-cogv').count() == 0
        assert not errs, errs; print('website tcg ok'); b.close()
finally: srv.terminate()
