"""0.84 Website: Admin Dashboard (login, ? popup, console, logs, communications, logout) with the database mocked. Run from the repo root."""
import json, subprocess, time
from playwright.sync_api import sync_playwright
subprocess.run(['node', '14-Website/build.mjs'], stdout=subprocess.DEVNULL, check=True)
srv = subprocess.Popen(['node', '14-Website/serve.mjs'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2)
CMDS = [{'name': 'who', 'min': 'mod', 'usage': 'who', 'help': 'List online players'}, {'name': 'tcgcoins', 'min': 'admin', 'usage': 'tcgcoins <player> <amount>', 'help': 'Give TCG coins'}]
reqs = {}; seen = []; role = ['admin']
def result(kind, b):
    if kind == 'login':
        if b.get('p_secret') != 'good': return {'ok': False, 'error': 'Wrong name or password.'}
        return {'ok': True, 'token': 'tok123', 'name': b['p_name'], 'role': role[0], 'commands': CMDS if role[0] == 'admin' else CMDS[:1], 'online': ['Vic']}
    if kind == 'cmd': return {'ok': True, 'lines': ['Online (1): Vic'] if b['p_line'] == 'who' else ['Done: ' + b['p_line']], 'online': ['Vic']}
def route(r):
    u = r.request.url; h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}
    if r.request.method == 'OPTIONS': return r.fulfill(status=204, headers=h)
    if 'config.js' in u: return r.fulfill(body="window.RUNETISM={supabaseUrl:'http://mock.test',anonKey:'eyJmock'};", content_type='application/javascript')
    if 'mock.test' in u:
        b = json.loads(r.request.post_data or '{}'); fn = u.split('/rpc/')[-1]
        if fn == 'admin_submit': reqs[b['p_id']] = result(b['p_kind'], b); seen.append(b); out = None
        elif fn == 'admin_poll': out = {'status': 'done', 'result': reqs.get(b['p_id'])}
        elif fn == 'admin_feed': out = [{'id': 1, 'ts': '2026-12-01T10:00:00Z', 'level': 'warn', 'text': 'Disk is slow'}, {'id': 2, 'ts': '2026-12-01T10:00:05Z', 'level': 'info', 'text': 'Vic: hello world'}] if b['p_after'] is None or b['p_after'] == 0 else []
        elif fn == 'admin_logout': out = True
        else: out = []
        return r.fulfill(body=json.dumps(out), content_type='application/json', headers=h)
    r.continue_()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1000, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/*', route)
        pg.goto('http://localhost:8090/#/admin'); pg.wait_for_selector('#adl', timeout=30000)
        pg.fill('#adn', 'Bender'); pg.fill('#adp', 'bad'); pg.click('#adl button'); pg.wait_for_function("document.querySelector('#ade').textContent.includes('Wrong')", timeout=15000)
        pg.fill('#adp', 'good'); pg.click('#adl button'); pg.wait_for_selector('.adm-tabs', timeout=15000)
        assert [t.strip() for t in pg.locator('.adm-tabs button').all_inner_texts()] == ['Panel', 'Console', 'Logs', 'Communications']
        assert pg.locator('#aT').count() == 1 and pg.locator('#aTP').count() == 1, 'admin sections shown'
        assert pg.locator('button[data-c^="goto"]').count() == 0, 'in-world commands hidden'
        pg.click('#adhelp'); pg.wait_for_selector('.adm-pop'); t = pg.inner_text('.adm-pop'); assert 'tcgcoins <player> <amount>' in t and 'List online players' in t, t
        pg.fill('#adhq', 'coins'); assert pg.locator('.adm-cmd:visible').count() == 1; pg.click('.adm-x'); assert pg.locator('.adm-pop').count() == 0
        pg.click('[data-t=console]'); pg.fill('#adc', 'tcgcoins Vic 500'); pg.press('#adc', 'Enter'); pg.wait_for_function("document.querySelector('#adout2').innerText.includes('Done: tcgcoins Vic 500')", timeout=15000)
        assert any(s.get('p_line') == 'tcgcoins Vic 500' and s.get('p_token') == 'tok123' for s in seen)
        pg.click('[data-t=log]'); pg.wait_for_selector('.adm-l'); assert 'Disk is slow' in pg.inner_text('#adfeed') and pg.locator('.l-warn').count() == 1
        pg.fill('#adq', 'nothing-like-this'); assert pg.locator('.adm-l').count() == 0; pg.fill('#adq', '')
        pg.click('[data-t=chat]'); pg.wait_for_function("document.querySelector('#adfeed').innerText.includes('Vic: hello world')", timeout=15000)
        pg.screenshot(path='/tmp/admin_dash.png')
        pg.reload(); pg.wait_for_selector('.adm-tabs', timeout=15000)  # session survives a reload
        pg.click('#adout'); pg.wait_for_selector('#adl', timeout=15000)
        # a moderator never sees the admin-only sections
        role[0] = 'mod'; pg.fill('#adn', 'Mody'); pg.fill('#adp', 'good'); pg.click('#adl button'); pg.wait_for_selector('.adm-tabs', timeout=15000)
        assert pg.locator('#aTP').count() == 0 and pg.locator('#aT').count() == 1 and 'Moderator' in pg.inner_text('.adm')
        assert not errs, errs; print('website admin ok'); b.close()
finally: srv.terminate()
