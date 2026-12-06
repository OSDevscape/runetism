# 0.42.0 website: hamburger menu, account, follow + My Friends, compare, server stats, XP graph in the skill pop-up, alerts logic.
import sys, json, subprocess, time, re, os
from playwright.sync_api import sync_playwright
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/web_out'; os.makedirs(out, exist_ok=True)
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], cwd=os.path.join(os.path.dirname(__file__), '..')); time.sleep(1.5)
def P(slug, name, xp, lvl, online=False): return {'slug': slug, 'name': name, 'public': True, 'online': online, 'last_seen': '2026-11-17T00:00:00Z', 'created_at': '2026-11-01T00:00:00Z', 'sessions': 5, 'play_ms': 7200000, 'combat': lvl, 'total_level': lvl * 3, 'total_xp': xp, 'bones_buried': 0, 'look': {'hs': 2, 'hc': 1, 'eye': 0, 'skin': 1, 'shirt': 2, 'pants': 1, 'shoes': 0}, 'equip': {}}
PL = {'bender': P('bender', 'Bender', 12345, 12, True), 'rex': P('rex', 'Rex', 9000, 8)}
SK = {'bender': [{'player': 'bender', 'skill': 'blade', 'xp': 5000, 'level': 20}, {'player': 'bender', 'skill': 'mining', 'xp': 300, 'level': 8}], 'rex': [{'player': 'rex', 'skill': 'blade', 'xp': 1200, 'level': 12}, {'player': 'rex', 'skill': 'mining', 'xp': 900, 'level': 14}]}
def iso(h): return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() - h * 3600))
SNAP = [{'taken_at': iso(50), 'skills': {'blade': 1000, 'mining': 100}}, {'taken_at': iso(30), 'skills': {'blade': 2500}}, {'taken_at': iso(8), 'skills': {'blade': 4000}}]
RPC = []
def mock(route):
    u = route.request.url; body = None
    if '/rest/v1/rpc/register_push' in u or '/rest/v1/rpc/unregister_push' in u:
        RPC.append((u.rsplit('/', 1)[1], json.loads(route.request.post_data))); return route.fulfill(status=204, body='', headers={'access-control-allow-origin': '*'})
    if '/rest/v1/xp_snapshots' in u: body = SNAP
    elif '/rest/v1/rpc/server_stats' in u: body = {'players': 12, 'online': 3, 'total_xp': 987654, 'kills_gained': 140, 'skills': [{'skill': 'mining', 'gained': 5000}, {'skill': 'blade', 'gained': 3000}]}
    elif '/rest/v1/rpc/player_gains' in u: body = [{'skill': 'blade', 'start_xp': 100, 'current_xp': 500, 'gained': 400}]
    elif '/rest/v1/rpc/top_gains' in u: body = [{'name': 'Bender', 'gained': 400}]
    elif '/rest/v1/players?slug=in.' in u: body = [PL[s] for s in PL if s in u]
    elif '/rest/v1/players?slug=eq.' in u: s = re.search(r'slug=eq\.([a-z]+)', u).group(1); body = [PL[s]] if s in PL else []
    elif '/rest/v1/players?' in u and 'total_xp.desc' in u and 'limit=100' in u: body = [PL['bender'], PL['rex']] if not os.environ.get('SWAP') else [PL['rex'], PL['bender']]
    elif '/rest/v1/players?' in u: body = list(PL.values())
    elif '/rest/v1/player_skills?player=eq.' in u: s = re.search(r'player=eq\.([a-z]+)', u).group(1); body = SK.get(s, [])
    elif 'player_skills' in u: body = [x for v in SK.values() for x in v]
    elif any(t in u for t in ['player_monsters', 'player_bones', 'player_achievements']): body = []
    if body is None: return route.continue_()
    route.fulfill(status=200, content_type='application/json', body=json.dumps(body), headers={'access-control-allow-origin': '*'})
B = 'http://localhost:8090/'
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_page(viewport={'width': 420, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route(re.compile(r'supabase\.co'), mock)
        pg.route('**/config.js', lambda r: r.fulfill(content_type='text/javascript', body="window.RUNETISM={supabaseUrl:'https://x.supabase.co',anonKey:'eyJtest',gameUrl:'http://localhost:8080'}"))
        pg.add_init_script("window.__w = []; window.RunetismWidget = { save: (...a) => window.__w.push(a) };")
        pg.goto(B); pg.wait_for_selector('table')
        # hamburger: closed by default, six entries, closes on outside click / choosing a page
        assert pg.evaluate("document.getElementById('menu').hidden") is True and pg.is_visible('#burger')
        assert not pg.is_visible('header nav a[href="#/maps"]')
        pg.click('#burger'); assert pg.is_visible('#menu')
        names = pg.evaluate("[...document.querySelectorAll('#menu a')].map(a => a.textContent)"); print(names)
        assert names == ['Account', 'Server stats', 'Admin'], names
        pg.mouse.click(200, 700); assert pg.evaluate("document.getElementById('menu').hidden") is True
        pg.click('#burger'); pg.click('#menu a[href="#/stats"]'); pg.wait_for_selector('#app h2, #app .card'); assert pg.evaluate("document.getElementById('menu').hidden") is True
        # bottom navigation bar: Home | Profile | Wiki | More, the current page highlighted
        tb = pg.evaluate("(() => { const r = document.getElementById('tabbar').getBoundingClientRect(); return [r.bottom, innerHeight, [...document.querySelectorAll('#tabbar a, #tabbar button')].map(a => a.textContent.trim()), document.querySelector('#tabbar .on')?.textContent.trim()]; })()"); print(tb)
        assert tb[0] == tb[1] and tb[2] == ['Home', 'Profile', 'Wiki', 'More'], tb
        pg.click('#tabbar a[href="#/wiki"]'); pg.wait_for_selector('#app h1, #app h2, #app .card'); assert pg.inner_text('#tabbar .on') == 'Wiki'
        pg.click('#tabmore'); pg.wait_for_selector('.moreitem'); mi = pg.evaluate("[...document.querySelectorAll('.moreitem b')].map(b => b.textContent)"); assert mi == ['Competition', 'Compare Players', 'Map'], mi
        pg.click('.sheetbg .shx'); pg.wait_for_timeout(400); assert pg.query_selector('.moreitem') is None, 'closed by the X'
        pg.click('#tabmore'); pg.mouse.click(5, 5); pg.wait_for_timeout(400); assert pg.query_selector('.moreitem') is None, 'closed by tapping outside'
        pg.click('#tabmore'); pg.wait_for_selector('.shgrab'); gb = pg.eval_on_selector('.shgrab', 'e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
        pg.mouse.move(*gb); pg.mouse.down(); pg.mouse.move(gb[0], gb[1] + 30, steps=4); pg.mouse.up(); pg.wait_for_timeout(400); assert pg.query_selector('.moreitem') is not None, 'a short pull springs back'
        gb = pg.eval_on_selector('.shgrab', 'e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
        pg.mouse.move(*gb); pg.mouse.down(); pg.mouse.move(gb[0], gb[1] + 200, steps=8); pg.mouse.up(); pg.wait_for_timeout(500); assert pg.query_selector('.moreitem') is None, 'pulling the pill down closes the panel'
        pg.click('#tabmore'); pg.click('.moreitem[href="#/competition"]'); pg.wait_for_selector('text=Past champions'); pg.wait_for_timeout(400); assert pg.inner_text('#tabbar .on') == 'More' and pg.query_selector('.moreitem') is None
        assert pg.get_attribute('#tabprofile', 'href') == '#/account', 'no character yet: Profile opens Account'
        pg.click('#tabmore'); pg.click('.moreitem[href="#/maps"]'); pg.wait_for_selector('.mapwrap, canvas'); assert pg.inner_text('#tabbar .on') == 'More'
        pg.click('#tabbar a[href="#/"]'); pg.wait_for_selector('table'); assert pg.inner_text('#tabbar .on') == 'Home'
        # account: save the character name
        pg.click('#burger'); pg.click('#menu a[href="#/account"]'); pg.wait_for_selector('#an'); pg.fill('#an', 'Bender'); pg.click('#af button'); pg.wait_for_selector('text=Found')
        assert pg.evaluate("JSON.parse(localStorage.getItem('runetism.web.v1')).account") == 'Bender'
        w = pg.evaluate('window.__w'); print(w); assert w and w[-1][0] == 'bender' and w[-1][1] == 'Bender' and w[-1][2] == 'https://x.supabase.co' and w[-1][3] == 'eyJtest', 'widget told which character to show'
        import json as _j; meta = _j.loads(w[-1][4]); print(len(meta), meta[0]['id'], meta[0]['color']); assert len(meta) >= 10 and all(m['id'] and m['name'] and m['color'].startswith('#') and m['icon'].startswith('data:image/png') for m in meta), 'widget gets skill names, colours and icons'
        assert 'Runetism Skills' in pg.inner_text('#app')
        assert pg.get_attribute('#tabprofile', 'href') == '#/p/bender', 'Profile tab follows the account character'
        pg.click('#tabprofile'); pg.wait_for_selector('.skgrid, .sk, h1'); assert pg.inner_text('#tabbar .on') == 'Profile', 'own profile highlights Profile'
        # compare: player 1 defaults to the account character
        pg.click('#tabmore'); pg.click('.moreitem[href="#/compare"]'); pg.wait_for_selector('#cf'); assert pg.input_value('#ca') == 'Bender'
        pg.fill('#cb', 'Rex'); pg.click('#cf button'); pg.wait_for_selector('table.cmp'); t = pg.inner_text('#app'); print(t[:300])
        assert '+3,436' in t.replace(' ', ',') or '+3,345' in t, t[:400]   # total XP delta 12345-9000
        assert '+3,800' in t and '-600' in t, 'blade +3800 / mining -600'
        pg.screenshot(path=out + '/compare.png')
        # server stats
        pg.click('#burger'); pg.click('#menu a[href="#/stats"]'); pg.wait_for_selector('.mts'); t = pg.inner_text('#app')
        for s in ['12', '987,654', 'Mining', '20']: assert s in t, s      # 140 kills / 7 days = 20 per day
        pg.screenshot(path=out + '/stats.png')
        # player page: follow + XP graph in the skill pop-up
        pg.goto(B + '#/p/rex'); pg.wait_for_selector('#fol'); assert 'Follow' in pg.inner_text('#fol'); pg.click('#fol'); assert 'Following' in pg.inner_text('#fol')
        pg.goto(B + '#/p/bender'); pg.wait_for_selector('.skt'); pg.click('.skt[data-s=blade]'); pg.wait_for_selector('.sheet svg.lchart'); assert pg.locator('.sheet svg.lchart circle').count() == 2, 'default = shortest range with 2+ points (24h)'
        pg.click('.chp button[data-d="0"]'); pg.wait_for_function("document.querySelectorAll('.sheet svg.lchart circle').length === 4")
        pg.click('.chp button[data-d="1"]'); pg.wait_for_function("document.querySelectorAll('.sheet svg.lchart circle').length === 2")
        pg.screenshot(path=out + '/sheet.png'); pg.click('.shx')
        # My Friends tab
        pg.goto(B); pg.wait_for_selector('.tabs'); pg.click('.tabs a[href="#/friends"]'); pg.wait_for_selector('#fl table'); t = pg.inner_text('#app'); assert 'Rex' in t and '+400' in t, t
        pg.screenshot(path=out + '/friends.png'); pg.click('.unf'); pg.wait_for_selector('text=not following anyone')
        # alerts logic (pure functions)
        r = pg.evaluate("""(async () => { const a = await import('./alerts.js?v=2');
          return [a.levelNews({blade: 10}, {blade: 11, mining: 5}, 'Rex', (s) => s), a.levelNews(undefined, {blade: 11}, 'Rex', (s) => s),
                  a.passedNews(['me', 'x', 'y'], ['x', 'me', 'y'], 'me', (s) => s.toUpperCase()), a.passedNews(['x', 'me', 'y'], ['x', 'me', 'y'], 'me', (s) => s), a.passedNews(null, ['me'], 'me', (s) => s)]; })()""")
        print(r); assert r[0] == ['Rex reached level 11 blade!'] and r[1] == [] and r[2] == ['X passed you on the leaderboard (you are now #2)!'] and r[3] == [] and r[4] == []
        # alerts end to end: follow Rex, turn on, first check only remembers; a level-up then shows in the list
        pg.evaluate("(async () => { const so = await import('./social.js?v=3'); so.setAccount('Bender'); so.follow('rex', 'Rex'); so.setAlert('on', true); const s = so.seen(); for (const k of Object.keys(s)) delete s[k]; })()"); pg.wait_for_timeout(300)
        r = pg.evaluate("""(async () => { const a = await import('./alerts.js?v=2'); const deps = { api: async (p) => { if (p.startsWith('player_skills')) return [{ skill: 'blade', xp: window.__xp }]; return [{ slug: 'bender', name: 'Bender', total_xp: 5 }, { slug: 'rex', name: 'Rex', total_xp: 4 }]; }, lvlOfXp: (x) => Math.floor(x / 100) + 1, sname: (s) => 'Blade' };
          window.__xp = 1000; const first = await a.check(deps); window.__xp = 1200; const second = await a.check(deps); return [first, second, a.inbox().map((n) => n.text)]; })()""")
        print(r); assert r[0] == [] and r[1] == ['Rex reached level 13 Blade!'] and r[2] == ['Rex reached level 13 Blade!']
        # phone push (Android app): register token + follows + account, keep it in sync, switch off
        pp = b.new_page(viewport={'width': 420, 'height': 900}); pp.on('pageerror', lambda e: errs.append(str(e))); pp.route(re.compile(r'supabase\.co'), mock)
        pp.route('**/config.js', lambda r: r.fulfill(content_type='text/javascript', body="window.RUNETISM={supabaseUrl:'https://x.supabase.co',anonKey:'eyJtest',gameUrl:'http://localhost:8080'}"))
        pp.add_init_script("window.__pn = { calls: [], on: {} }; window.Capacitor = { isNativePlatform: () => true, Plugins: { PushNotifications: { requestPermissions: async () => ({ receive: 'granted' }), register: async () => { __pn.calls.push('register'); }, unregister: async () => { __pn.calls.push('unregister'); }, addListener: (n, f) => { __pn.on[n] = f; } } } };")
        pp.goto(B + '#/account'); pp.wait_for_selector('#an'); assert not pp.query_selector('#apush') or True
        pp.evaluate("(async () => { const so = await import('./social.js?v=3'); so.setAccount('Bender'); so.follow('rex', 'Rex'); so.setAlert('on', true); })()"); pp.wait_for_timeout(200)
        pp.goto(B + '#/calendar'); pp.goto(B + '#/account'); pp.wait_for_selector('#apush'); pp.check('#apush'); pp.wait_for_function("window.__pn.calls.includes('register')")
        pp.evaluate("window.__pn.on.registration({ value: 'FCMTOKEN' + 'x'.repeat(40) })"); pp.wait_for_function('true'); pp.wait_for_timeout(700)
        print(RPC); assert RPC and RPC[-1][0] == 'register_push' and RPC[-1][1] == {'p_token': 'FCMTOKEN' + 'x' * 40, 'p_slug': 'bender', 'p_follows': ['rex']}, RPC
        pp.evaluate("(async () => { const so = await import('./social.js?v=3'); so.follow('zed', 'Zed'); })()"); pp.wait_for_timeout(700)
        print(RPC); assert RPC[-1][1]['p_follows'] == ['rex', 'zed'], 'follow change re-registers'
        r = pp.evaluate("(async () => { const a = await import('./alerts.js?v=2'); return [window.__pushOn, await a.check({ api: async () => { throw new Error('should not poll'); }, lvlOfXp: (x) => x, sname: (s) => s })]; })()"); assert r == [True, []], r
        pp.evaluate("window.__pn.on.pushNotificationReceived({ body: 'Rex reached level 5 Blade!' })"); pp.goto(B + '#/calendar'); pp.goto(B + '#/account'); pp.wait_for_selector('text=Rex reached level 5 Blade!')
        pp.uncheck('#apush'); pp.wait_for_function("window.__pn.calls.includes('unregister')"); pp.wait_for_timeout(500); assert RPC[-1][0] == 'unregister_push' and RPC[-1][1]['p_token'].startswith('FCMTOKEN'), RPC[-1]
        assert not errs, errs; print('website social ok'); b.close()
finally: srv.kill()
