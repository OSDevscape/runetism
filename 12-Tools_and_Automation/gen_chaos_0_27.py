#!/usr/bin/env python3
"""Runetism 0.27: Chaos (mid) + Wrath (high) runes, altars, staffs, spells, guide pages. Idempotent. Run after gen_realm_0_25.py."""
import json, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '06-Game_Data')
L = lambda f: json.load(open(os.path.join(D, f)))
def S(f, d): json.dump(d, open(os.path.join(D, f), 'w'), indent=1, ensure_ascii=False); open(os.path.join(D, f), 'a').write('\n')
items, cfg, spells, guides = L('items.json'), L('config.json'), L('spells.json'), L('guides.json')
NEWIDS = {'chaos_rune', 'wrath_rune', 'staff_chaos', 'staff_wrath'}
items = [i for i in items if i['id'] not in NEWIDS]
items += [dict(id='chaos_rune', name='Chaos rune', value=38, stack=True, rune='chaos', examine='Yellow and restless. It never sits still.'),
          dict(id='wrath_rune', name='Wrath rune', value=66, stack=True, rune='wrath', examine='Orange and angry. It hums with power.'),
          dict(id='staff_chaos', name='Chaos staff', value=1450, slot='mainhand', reqSkill='magic', reqLevel=46, atk=1, str=1, **{'def': 0}, examine='Never runs out of chaos runes.', matk=45, speed=5, infinite='chaos'),
          dict(id='staff_wrath', name='Wrath staff', value=2100, slot='mainhand', reqSkill='magic', reqLevel=76, atk=1, str=1, **{'def': 0}, examine='Never runs out of wrath runes.', matk=64, speed=5, infinite='wrath')]
# altars (palette colours; rooms are in the ring of the Underworld)
cfg['altars'] = [a for a in cfg['altars'] if a['id'] not in ('chaos', 'wrath')]
cfg['altars'] += [dict(id='chaos', name='Chaos altar', rune='chaos_rune', reqLevel=45, xp=9, x=0, y=0, col=0xF2C811, floor='X'),
                  dict(id='wrath', name='Wrath altar', rune='wrath_rune', reqLevel=75, xp=11, x=0, y=0, col=0xE8661A, floor='Z')]
# spells: chaos = mid levels, wrath = high levels
spells = [s for s in spells if s.get('element') not in ('chaos', 'wrath')]
for lvl, mx, rn in ((46, 31, {'chaos': 3}), (56, 38, {'chaos': 4, 'fire': 2}), (66, 45, {'chaos': 5, 'earth': 3})):
    nm = {46: 'Burst', 56: 'Blast', 66: 'Wave'}[lvl]
    spells.append(dict(id=f'chaos_{nm.lower()}', name=f'Chaos {nm}', type='combat', level=lvl, runes=rn, max=mx, xp=round(mx * 1.6, 1), element='chaos'))
for lvl, mx, rn, nm in ((76, 50, {'wrath': 3}, 'Bolt'), (84, 56, {'wrath': 4, 'air': 2}, 'Blast'), (91, 63, {'wrath': 5, 'water': 3}, 'Wave'), (98, 71, {'wrath': 6, 'fire': 4}, 'Storm')):
    spells.append(dict(id=f'wrath_{nm.lower()}', name=f'Wrath {nm}', type='combat', level=lvl, runes=rn, max=mx, xp=round(mx * 1.6, 1), element='wrath'))
# Zephyr
mage = [n for n in cfg['npcs'] if n['id'] == 'mage'][0]
for k in ('sells', 'buys', 'stores'):
    for i in ('chaos_rune', 'wrath_rune', 'staff_chaos', 'staff_wrath'):
        if i not in mage[k]: mage[k].append(i)
g = guides['mage']
for c in g['chapters']:
    if c['id'] == 'runecrafting':
        c['pages'] = [p for p in c['pages'] if not p.startswith('Chaos ')]
        i = [k for k, p in enumerate(c['pages']) if p.startswith('Water needs')][0]
        c['pages'].insert(i + 1, 'Chaos needs level 45. Wrath needs level 75. [chaos_rune] [wrath_rune]')
    if c['id'] == 'realm':
        c['pages'] = ['My portal leads to the Rune Hub. Step in!', 'Eight portals ring the Hub. Each one leads to a room.', 'Each room has one altar. Take essence to it. It turns into runes. [air_rune]', 'Chaos and Wrath rooms are for big spells. [staff_chaos]']
for c in guides['slayer']['chapters']:
    if c['id'] == 'magic' and not any('Chaos' in p for p in c['pages']):
        c['pages'].insert(5, 'Chaos spells need level 46. Wrath spells need level 76.')
S('items.json', items); S('config.json', cfg); S('spells.json', spells); S('guides.json', guides)
print('chaos/wrath data written')
