# 0.81: every monster and pet has its own hand-built model (no two alike). Usage: python3 monster_models_ui_test.py   (serves the client itself)
import subprocess, time, os
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '02-Game_Client', 'web-prototype')
srv = subprocess.Popen(['python3', '-m', 'http.server', '8124'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8124/index.html'); pg.wait_for_timeout(1500)
    errs.clear(); res = pg.evaluate("""async () => { const [art, mm, T] = await Promise.all([import('./art.js?v=50'), import('./monster_models.js?v=1'), import('three')]);       return { n: Object.keys(mm.SPEC).length, specs: Object.keys(mm.SPEC), sig: Object.keys(mm.SPEC).map((id) => { const g = art.makeMonster(id), bb = new T.Box3().setFromObject(g), s = bb.getSize(new T.Vector3()); let meshes = 0, cols = new Set(); g.traverse((o) => { if (o.isMesh) { meshes++; cols.add(o.material.color.getHex()); } }); return [id, meshes, +s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), cols.size]; }) }; }""")
    print('models', res['n']); assert res['n'] == 99, res['n']
    sigs = {tuple(r[1:]) for r in res['sig']}; print('distinct shapes', len(sigs)); assert len(sigs) >= 95, len(sigs)
    assert all(r[1] >= 6 for r in res['sig']), [r for r in res['sig'] if r[1] < 6]
    assert not errs, errs[:3]; print('monster models ok')
finally: srv.terminate()
