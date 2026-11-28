# Re-renders the PNGs from the SVGs. Run: python3 render.py
from playwright.sync_api import sync_playwright
import os
d = os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def png(svg, out, w, h, transparent=False):
        pg = b.new_page(viewport={'width': w, 'height': h})
        svgtxt = open(f'{d}/{svg}').read()
        pg.set_content('<style>html,body{margin:0;background:transparent}svg{width:%dpx;height:%dpx;display:block}</style>' % (w, h) + svgtxt)
        pg.screenshot(path=f'{d}/{out}', omit_background=True); pg.close()
    for n in ('game', 'hiscores'):
        for s in (1024, 512, 192): png(f'icon-{n}.svg', f'icon-{n}-{s}.png', s, s)
    png('runetism-logo.svg', 'runetism-logo.png', 1480, 512); png('hiscores-logo.svg', 'hiscores-logo.png', 1480, 512)
    png('runetism-mark.svg', 'runetism-mark.png', 512, 512); png('hiscores-mark.svg', 'hiscores-mark.png', 512, 512)
    b.close()
