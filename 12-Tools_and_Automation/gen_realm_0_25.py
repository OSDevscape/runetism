#!/usr/bin/env python3
"""Runetism 0.25: Nature rune + altar, High Alchemy, altar themes for the Rune Realm, guide chapter. Idempotent."""
import json, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); D = os.path.join(ROOT, '06-Game_Data')
L = lambda f: json.load(open(os.path.join(D, f))); 
def S(f, d): json.dump(d, open(os.path.join(D, f), 'w'), indent=1, ensure_ascii=False); open(os.path.join(D, f), 'a').write('\n')
items = L('items.json'); cfg = L('config.json'); spells = L('spells.json'); guides = L('guides.json')

# --- Nature rune
items = [i for i in items if i['id'] != 'nature_rune']
items.append(dict(id='nature_rune', name='Nature rune', value=24, stack=True, rune='nature', examine='Green and alive. It turns things into gold.'))
# --- altars: one room each in the Rune Realm. col = theme colour, floor = tile letter of the room floor
THEME = {'air': (0xbfe8ff, 'A'), 'water': (0x3a8fe0, 'W'), 'earth': (0x8a6a3c, 'E'), 'fire': (0xff6a1a, 'F'), 'nature': (0x4fcf5a, 'N'), 'cosmic': (0x9a6cf0, 'C')}
alt = {a['id']: a for a in cfg['altars']}
alt['nature'] = dict(id='nature', name='Nature altar', rune='nature_rune', reqLevel=20, xp=7.5, x=0, y=0)
cfg['altars'] = [alt[k] for k in THEME]
for k, a in alt.items(): a['col'], a['floor'] = THEME[k]
# --- High Alchemy: item -> Gold (a bit more than Marla pays) + Magic XP
cfg['alchemy'] = dict(payRate=0.75, cooldownTicks=3)
spells = [s for s in spells if s['id'] != 'high_alchemy']
spells.append(dict(id='high_alchemy', name='High Alchemy', type='alch', level=25, runes={'nature': 1, 'fire': 2}, xp=31))
# --- Zephyr sells / buys nature runes
mage = [n for n in cfg['npcs'] if n['id'] == 'mage'][0]
for k in ('sells', 'buys', 'stores'):
    if 'nature_rune' not in mage[k]: mage[k].append('nature_rune')
mage['greeting'] = 'Hello! I am Zephyr. I sell staffs and runes. My portal leads to the Rune Realm.'
# --- guide (easy words)
g = guides['mage']; g['chapters'] = [c for c in g['chapters'] if c['id'] not in ('realm', 'alchemy')]
g['chapters'].append(dict(id='realm', title='Rune Realm', icon='rune_essence', pages=["My portal leads to the Rune Realm. Step in!", "Each portal there is a room. Each room has one altar.", "Take essence to an altar. It turns into runes. [air_rune]"]))
g['chapters'].append(dict(id='alchemy', title='High Alchemy', icon='nature_rune', pages=["Nature runes need level 20 at the altar.", "High Alchemy is Magic level 25. [nature_rune]", "Cast it, then click an item. The item turns into Gold.", "It also trains Magic. No fighting needed!"]))
def fix(pages, old, new):
    for i, t in enumerate(pages):
        if t == old: pages[i] = new
for c in g['chapters']:
    if c['id'] == 'runecrafting':
        fix(c['pages'], 'Carry the essence north of town. Follow the path to the Rune Shrine.', 'Carry the essence to the portal next to me. Step through!')
        fix(c['pages'], 'The shrine has 5 altars. Click one. All your essence turns into runes!', 'Inside, pick a portal. Each room has one altar. Click it!')
        fix(c['pages'], 'Water needs level 5. Earth 9. Fire 14. Cosmic 27.', 'Water needs level 5. Earth 9. Fire 14. Nature 20. Cosmic 27.')
    if c['id'] == 'cosmic':
        fix(c['pages'], 'Mine Rune essence. [rune_essence] Brokk shows you. Take it to the Cosmic altar at the Rune Shrine.', 'Mine Rune essence. [rune_essence] Brokk shows you. Take it to the Cosmic room in the Rune Realm.')
import re
g['intro'] = re.sub(r'\d+ things', f"{len(g['chapters'])} things", g['intro'])
S('items.json', items); S('config.json', cfg); S('spells.json', spells); S('guides.json', guides)
print('realm/nature/alchemy data written')
