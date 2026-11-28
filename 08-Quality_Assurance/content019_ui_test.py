"""Headless-Chrome check of the 0.19 content art: every item icon draws, every monster has a model, combo menu data arrives.
Run against a FRESH save dir: python3 content019_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Bender'); pg.fill('#pw', 'benderpass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length', timeout=20000)
    assert pg.evaluate('(window.__osd.info.combos||[]).length') == 6
    r = pg.evaluate("""async () => {
      const art = await import('./art.js?v=33'); const THREE = await import('three');
      const info = window.__osd.info, items = Object.keys(info.defs.items), mons = Object.values(info.defs.monsters);
      const wrap = document.createElement('div'); wrap.id = 'sheet'; wrap.style.cssText = 'position:fixed;inset:0;background:#222;z-index:99999;overflow:auto;padding:6px';
      const plain = new Set(); const seen = new Map();
      for (const id of items) { const u = art.iconUrl(id); const im = new Image(); im.src = u; im.title = id; im.style.cssText = 'width:36px;height:36px;image-rendering:pixelated;margin:1px'; wrap.appendChild(im); }
      const bad = []; for (const m of mons) { const g = art.makeMonster(m.id); if (!g.children.length) bad.push(m.id); }
      const rd = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); rd.setSize(120, 120);
      for (const m of mons.filter((m) => m.level >= 4)) { const sc = new THREE.Scene(); sc.add(new THREE.AmbientLight(0xffffff, 1.4)); const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(2, 4, 3); sc.add(dl); sc.background = new THREE.Color(0x3a4048);
        const g = art.makeMonster(m.id); sc.add(g); const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 50); cam.position.set(2.6, 2.2, 3.4); cam.lookAt(0, 0.9, 0); rd.render(sc, cam);
        const im = new Image(); im.src = rd.domElement.toDataURL(); im.style.cssText = 'width:120px;height:120px;margin:2px'; wrap.appendChild(im); }
      document.body.appendChild(wrap); await new Promise((r) => setTimeout(r, 500));
      return { items: items.length, mons: mons.length, bad };
    }""")
    print(r); assert not r['bad'], r['bad']
    pg.screenshot(path=f'{out}/c19_sheet.png', full_page=False)
    pg.evaluate("document.getElementById('sheet').scrollTop = 99999"); pg.wait_for_timeout(300); pg.screenshot(path=f'{out}/c19_sheet2.png')
    assert not errs, errs[:5]; print('content019 ui ok'); b.close()
