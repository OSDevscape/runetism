# Serves 14-Website/www and mocks the Supabase REST API, then checks home + player + search pages. Usage: python3 website_ui_test.py outdir
import sys, json, subprocess, time, re
from playwright.sync_api import sync_playwright
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/web_out'
import os; os.makedirs(out, exist_ok=True)
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], cwd=os.path.join(os.path.dirname(__file__), '..')); time.sleep(1.5)
P = {'slug': 'bender', 'name': 'Bender', 'public': True, 'online': True, 'last_seen': '2026-11-17T00:00:00Z', 'created_at': '2026-11-01T00:00:00Z', 'sessions': 5, 'play_ms': 7200000, 'combat': 12, 'total_level': 80, 'total_xp': 12345, 'bones_buried': 4,
     'look': {'hs': 2, 'hc': 1, 'eye': 0, 'skin': 1, 'shirt': 2, 'pants': 1, 'shoes': 0}, 'equip': {'weapon': 'bronze_sword'}}
def mock(route):
    u = route.request.url; body = None
    if '/rest/v1/players?slug=eq' in u: body = [P]
    elif '/rest/v1/players?name=ilike' in u or 'order=total_xp' in u: body = [P]
    elif 'order=last_seen' in u: body = [P]
    elif 'player_skills' in u: body = [{'player': 'bender', 'skill': 'blade', 'xp': 500, 'level': 12}]
    elif 'player_monsters' in u: body = [{'player': 'bender', 'monster': 'marsh_skitter', 'killed': True, 'kc': 7, 'pb': 3.2, 'last_kill': '2026-11-16T00:00:00Z'}]
    elif 'player_bones' in u: body = [{'player': 'bender', 'bone': 'boar_bones', 'buried': 4, 'xp_each': 7}]
    elif 'player_achievements' in u: body = [{'player': 'bender', 'achievement': 'tree_hugger', 'unlocked_at': '2026-11-10T00:00:00Z'}]
    elif 'rpc/player_gains' in u: body = [{'skill': 'blade', 'start_xp': 100, 'current_xp': 500, 'gained': 400}]
    elif 'rpc/top_gains' in u: body = [{'name': 'Bender', 'gained': 400}]
    if body is None: return route.continue_()
    route.fulfill(status=200, content_type='application/json', body=json.dumps(body), headers={'access-control-allow-origin': '*'})
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_page(viewport={'width': 900, 'height': 1100}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route(re.compile(r'supabase\.co'), mock)
        pg.add_init_script("window.__exit=0;window.Capacitor={Plugins:{App:{addListener:(n,f)=>{window.__back=f},exitApp:()=>{window.__exit++}}}};")
        pg.route('**/config.js', lambda r: r.fulfill(content_type='text/javascript', body="window.RUNETISM={supabaseUrl:'https://x.supabase.co',anonKey:'eyJtest',gameUrl:'http://localhost:8080'}"))
        pg.goto('http://localhost:8090/'); pg.wait_for_selector('table'); assert 'Bender' in pg.inner_text('#app'); pg.screenshot(path=out + '/home.png')
        pg.goto('http://localhost:8090/#/p/bender'); pg.wait_for_selector('.skt b'); t = pg.inner_text('#app')
        for s in ['Bender', '2.0 h', '12', 'Bones buried']: assert s in t, s
        assert pg.query_selector('#pt canvas'); pg.screenshot(path=out + '/player.png')
        pg.fill('#q', 'ben'); pg.press('#q', 'Enter'); pg.wait_for_selector('a[href="#/p/bender"]')
        pg.goto('http://localhost:8090/#/p/nobody'); 
        assert not pg.query_selector('#play')
        pg.goto('http://localhost:8090/#/p/bender'); pg.wait_for_selector('.skt b'); pg.evaluate("location.hash='#/'"); pg.wait_for_selector('table'); pg.evaluate("location.hash='#/p/bender'"); pg.wait_for_selector('.skt b')
        pg.evaluate('window.__back()'); pg.wait_for_selector('table'); assert pg.evaluate('window.__exit') == 0
        pg.evaluate('window.__back()'); assert pg.evaluate('window.__exit') == 1
        assert not errs, errs; print('website ok'); b.close()
finally: srv.kill()
