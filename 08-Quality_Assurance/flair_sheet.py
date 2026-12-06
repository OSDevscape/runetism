"""Contact sheet of every armour / outfit / cape icon, one row per set. Run against a running server."""
import sys, json
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
items = json.load(open('../06-Game_Data/items.json'))
ids = [i['id'] for i in items if i.get('slot') in ('head', 'body', 'legs', 'hands', 'feet', 'back')]
import re
rows = {}
for i in ids:
    m = re.match(r'^(.*?)_hide_', i); k = (m.group(1) + '_hide') if m else (re.match(r'^(.*?)_(helm|body|legs|boots|gauntlets|hat|gloves|slippers|robe_top|robe_bottom|coif|vambraces|cape)$', i) or [0, i])[1]
    rows.setdefault('CAPES' if i.endswith('_cape') else k, []).append(i)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1500, 'height': 1000}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url)
    html = pg.evaluate("""async (rows) => { const m = await import('./art.js'); let h = '<body style="background:#2a241a;color:#ddd;font:11px sans-serif;margin:6px">';
      for (const [k, ids] of Object.entries(rows)) { h += `<div style="display:flex;align-items:center;gap:3px;margin:2px 0"><b style="width:90px">${k}</b>` + ids.map(i => `<img title="${i}" src="${m.iconUrl(i)}" width="72" height="72" style="image-rendering:pixelated;background:#3a3122">`).join('') + '</div>'; } return h; }""", rows)
    pg.set_content(html); pg.set_viewport_size({'width': 1500, 'height': 40 * len(rows) + 60 + 40 * 2})
    pg.screenshot(path=out + '/flair_all.png', full_page=True)
    for name, keys in {'melee': ['bronze','iron','steel','cinder','gloom','emberite','voidsteel','starsteel','dawnsteel','aether'], 'ranged': ['leather','studded','steel_hide','cinder_hide','gloom_hide','emberite_hide','voidsteel_hide','starsteel_hide','dawnsteel_hide','aether_hide'], 'magic': ['linen','wool','cotton','spidersilk','wraithcloth','emberweave','frostsilk','stormsilk','duskweave','starweave'], 'outfits': ['lumberjack','prospector','angler','blacksmith','chef','pyro','harvester','archer','tailor','CAPES']}.items():
        h = html.split('<div ')[0] + ''.join('<div ' + d for d in html.split('<div ')[1:] if any(f'<b style="width:90px">{k}</b>' in d for k in keys))
        pg.set_content(h); pg.screenshot(path=f'{out}/flair_{name}.png', full_page=True)
    print('errors', errs); b.close()
