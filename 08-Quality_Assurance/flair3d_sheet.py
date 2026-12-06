"""3D contact sheet: one hero per set, wearing the full set (front), plus capes (back). Needs a running server; copy flair3d_preview.html into the client folder as _preview.html first (and delete it afterwards)."""
import sys, json, urllib.parse
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
sets = {'melee': [('{s}_helm', '{s}_body', '{s}_legs', '{s}_gauntlets', '{s}_boots'), ['bronze','iron','steel','cinder','gloom','emberite','voidsteel','starsteel','dawnsteel','aether']],
        'ranged': [('{s}_hide_coif', '{s}_hide_body', '{s}_hide_legs', '{s}_hide_vambraces', '{s}_hide_boots'), ['steel','cinder','gloom','emberite','voidsteel','starsteel','dawnsteel','aether']],
        'magic': [('{s}_hat', '{s}_robe_top', '{s}_robe_bottom', '{s}_gloves', '{s}_slippers'), ['linen','wool','cotton','spidersilk','wraithcloth','emberweave','frostsilk','stormsilk','duskweave','starweave']],
        'outfits': [('{s}_helm', '{s}_body', '{s}_legs', '{s}_gauntlets', '{s}_boots'), ['lumberjack','prospector','angler','blacksmith','chef','pyro','harvester','archer','tailor']]}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    for name, (pat, ss) in sets.items():
        eq = [dict(zip(['head', 'body', 'legs', 'hands', 'feet'], [x.format(s=s) for x in pat])) for s in ss]
        pg = b.new_page(viewport={'width': 1500, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(f'{url}/_preview.html?e=' + urllib.parse.quote(json.dumps(eq))); pg.wait_for_function('window.DONE', timeout=20000); pg.screenshot(path=f'{out}/f3d_{name}.png'); pg.close()
    caps = [{'back': c} for c in ['blade_cape','might_cape','guard_cape','ranged_cape','magic_cape','vigor_cape','prayer_cape','mining_cape','woodcutting_cape','fishing_cape','smithing_cape','cooking_cape','firemaking_cape','farming_cape','slayer_cape','fletching_cape','crafting_cape','runecrafting_cape','maxed_cape']]
    pg = b.new_page(viewport={'width': 1500, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'{url}/_preview.html?back=1&e=' + urllib.parse.quote(json.dumps(caps))); pg.wait_for_function('window.DONE', timeout=20000); pg.screenshot(path=f'{out}/f3d_capes.png')
    print('errors', errs[:5]); b.close()
