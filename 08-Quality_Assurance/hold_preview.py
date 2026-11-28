"""Build 0.15.0: render the character holding staff / bows / tools from front and side to a PNG for a visual check (no login needed)."""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
JS = """async (WHICH) => {
  const THREE = await import('three'); const A = await import('/art.js?v=22');
  const SETS = {all: [['staff_fire', null], ['thorn_shortbow', null], ['oak_longbow', null], ['wardens_edge', null], [null, 'bronze_pickaxe'], [null, 'bronze_hatchet'], [null, 'small_net'], [null, 'fishing_rod'], [null, 'tinderbox'], [null, 'hammer'], [null, 'knife'], [null, 'needle'], [null, 'chisel'], [null, 'trowel'], [null, 'watering_can']], bows: [['thorn_shortbow', null], ['oak_longbow', null], ['staff_water', null]]}; const sets = SETS[WHICH];
  const W = WHICH === 'bows' ? 330 : 170, H = WHICH === 'bows' ? 430 : 230, cv = document.createElement('canvas'); cv.width = W * sets.length; cv.height = H * 2; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#556'; document.body.appendChild(cv);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); const ctx = cv.getContext('2d');
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4e0, 0x55603f, 1.4)); const d = new THREE.DirectionalLight(0xfff0d0, 1); d.position.set(2, 4, 3); sc.add(d);
  const cam = new THREE.PerspectiveCamera(32, W / H, 0.1, 50); cam.position.set(0, WHICH === 'bows' ? 0.95 : 1.05, WHICH === 'bows' ? 3.4 : 4.4); cam.lookAt(0, 0.95, 0);
  sets.forEach(([w, tool], i) => {
    const m = A.makeHuman(w ? { mainhand: w } : {}, null); if (tool) A.holdTool(m, tool); sc.add(m);
    [[0.5, 0], [Math.PI / 2 + 0.2, 1]].concat(WHICH === 'bows' ? [] : []).forEach(([ry, row]) => { m.rotation.y = ry; r.render(sc, cam); ctx.drawImage(r.domElement, i * W, row * H); });
    sc.remove(m);
  });
  return 'ok';
}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 2700, 'height': 480}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(url); print(pg.evaluate(JS, sys.argv[3] if len(sys.argv) > 3 else 'all')); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/hold_preview.png'); print(errs); b.close()
