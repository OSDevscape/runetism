#!/usr/bin/env python3
"""Runetism 0.20 content generator: mage robes (cloth), new fish + cooking tiers + dishes, harpoon, monster hide types.
Runs gen_content_0_19.py first (it rebuilds its own rows), then adds the 0.20 rows. Idempotent."""
import json, os, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
D = os.path.join(ROOT, '06-Game_Data')
subprocess.check_call([sys.executable, os.path.join(ROOT, '12-Tools_and_Automation', 'gen_content_0_19.py')])
def load(f): return json.load(open(os.path.join(D, f)))
def save(f, d): json.dump(d, open(os.path.join(D, f), 'w'), indent=1, ensure_ascii=False); open(os.path.join(D, f), 'a').write('\n')
items = load('items.json'); recipes = load('recipes.json'); res = load('resources.json'); monsters = load('monsters.json'); cfg = load('config.json'); guides = load('guides.json')
marker = os.path.join(D, '_generated_0_20.json')
if os.path.exists(marker):
    old = json.load(open(marker))
    items = [i for i in items if i['id'] not in old['items']]; recipes = [r for r in recipes if r['id'] not in old['recipes']]
    res['nodes'] = [n for n in res['nodes'] if n['id'] not in old['nodes']]
    for m in monsters: m['loot'] = [l for l in m['loot'] if l['item'] not in old['items']]
made = dict(items=[], recipes=[], nodes=[])
def addi(**k): items.append(k); made['items'].append(k['id']); return k
def addr(**k): recipes.append(k); made['recipes'].append(k['id'])
mon = {m['id']: m for m in monsters}
def drop(monster, item, lo, hi, chance): mon[monster]['loot'].append(dict(item=item, min=lo, max=hi, chance=chance))

# ---------------------------------------------------------------- hides from monsters (used by the 0.19 hide armour sets)
HIDES = [('wolf_hide', 'Wolf hide', 'thorn_wolf', 'Coarse grey fur.'), ('ogre_hide', 'Ogre hide', 'ridge_ogre', 'Thick and warty.'), ('stalker_hide', 'Stalker hide', 'pale_stalker', 'Pale and soft.'),
         ('drake_hide', 'Drake hide', 'cinder_drake', 'Scaly and warm.'), ('hound_hide', 'Hound hide', 'blight_hound', 'Smells awful. Wears well.'), ('harpy_hide', 'Harpy hide', 'storm_harpy', 'Tough, with feathers.'),
         ('magma_hide', 'Magma hide', 'magma_beast', 'Cracked and glowing.'), ('serpent_hide', 'Serpent hide', 'abyss_serpent', 'Wet, dark scales.')]
for i, (hid, HN, m, ex) in enumerate(HIDES):
    addi(id=hid, name=HN, value=12 + i * 14, examine=ex); drop(m, hid, 1, 3, 0.6)
    if m != 'thorn_wolf': pass

# ---------------------------------------------------------------- mage robes
# (cloth id, set name, magic level, source monster or None for the shop)
CLOTH = [('linen', 'Linen', 1, None), ('wool', 'Wool', 10, 'cellar_gnawer'), ('cotton', 'Cotton', 20, 'basin_bandit'), ('spidersilk', 'Spidersilk', 30, 'crypt_spider'), ('wraithcloth', 'Wraithcloth', 40, 'wraith_acolyte'),
         ('emberweave', 'Emberweave', 50, 'ember_knight'), ('frostsilk', 'Frostsilk', 60, 'frost_banshee'), ('stormsilk', 'Stormsilk', 70, 'storm_harpy'), ('duskweave', 'Duskweave', 80, 'dusk_reaper'), ('starweave', 'Starweave', 90, 'star_phantom')]
PIECE = [('hat', 'head', 'hat', 0.5, 1, 0), ('gloves', 'hands', 'gloves', 0.4, 1, 2), ('slippers', 'feet', 'slippers', 0.4, 1, 3), ('robe_bottom', 'legs', 'robe bottom', 0.8, 2, 5), ('robe_top', 'body', 'robe top', 1.0, 3, 7)]
for i, (cid, CN, L, src) in enumerate(CLOTH):
    cloth = cid + '_cloth'
    addi(id=cloth, name=f'{CN} cloth', value=4 + i * 8, examine='Soft cloth for sewing robes.')
    if src: drop(src, cloth, 1, 3, 0.55)
    top = round(3 + L * 0.35)
    for pid, slot, PN, f, n, off in PIECE:
        addi(id=f'{cid}_{pid}', name=f'{CN} {PN}', value=round((30 + L * 5) * f * 1.6), slot=slot, reqSkill='magic', reqLevel=L, atk=0, str=0, **{'def': max(1, round((1 + L * 0.12) * f))}, matk=max(1, round(top * f)), examine='Light robes. They help your spells.')
        addr(id=f'craft_{cid}_{pid}', name=f'{CN} {PN}', station='workbench', skill='crafting', reqLevel=min(99, max(1, L - 1 + off)), xp=round(8 + L * 0.8 + off * 4 + n * 4), inputs={cloth: n}, output=f'{cid}_{pid}', qty=1, tool='needle')

# ---------------------------------------------------------------- fish + cooking
# (id, Name, fishing level, tool, verb)
FISH = [('carp', 'Mirecarp', 22, 'rod'), ('eel', 'Bogeel', 38, 'rod'), ('bass', 'Deepbass', 46, 'rod'), ('lobster', 'Reef lobster', 55, 'harpoon'), ('swordfish', 'Swordfish', 65, 'harpoon'),
        ('shark', 'Gloomshark', 75, 'harpoon'), ('manta', 'Manta', 85, 'harpoon'), ('lanternfish', 'Lanternfish', 95, 'harpoon')]
addi(id='harpoon', name='Harpoon', value=120, tool='harpoon', tier=1, examine='For big fish. Throw with care.')
heal = lambda L: round(0.5 * L + (L / 99) ** 2 * 25)
for i, (fid, FN, L, tool) in enumerate(FISH):
    raw, cooked, cl = f'raw_{fid}', f'cooked_{fid}', L + 2
    addi(id=raw, name=f'Raw {FN.lower()}', value=8 + L, heal=max(2, round(heal(cl) / 6)), examine='Edible raw, but far better cooked.')
    addi(id=cooked, name=f'Cooked {FN.lower()}', value=14 + L * 2, heal=heal(cl), examine='Hot and tasty.')
    res['nodes'].append(dict(id=f'{fid}_spot', name=f'{FN} shoal', skill='fishing', tool=tool, reqLevel=L, xp=round(10 + L * 2.6, 1), yield_=raw, attemptTicks=6 + (1 if L >= 65 else 0), depleteChance=0.0, respawnTicks=0, verb=tool)); made['nodes'].append(f'{fid}_spot')
    addr(id=f'grill_{fid}', name=f'Cooked {FN.lower()}', station='range', skill='cooking', reqLevel=cl, xp=round(cl * 1.6 + 20), inputs={raw: 1}, output=cooked, qty=1, grill=True)
DISHES = [  # id, Name, level, inputs
 ('carp_wrap', 'Carp & cabbage wrap', 36, {'cooked_carp': 1, 'marshcabbage': 1}), ('pumpkin_soup', 'Gloompumpkin soup', 42, {'gloompumpkin': 2, 'bog_onion': 1}),
 ('eel_pie', 'Bogeel pie', 46, {'cooked_eel': 1, 'gloompumpkin': 1, 'hearthwheat': 2}), ('bass_plate', 'Deepbass & beet plate', 52, {'cooked_bass': 1, 'emberbeet': 1, 'mirepotato': 1}),
 ('squash_mash', 'Moonsquash mash', 58, {'moonsquash': 2, 'mirepotato': 1}), ('lobster_roll', 'Lobster roll', 62, {'cooked_lobster': 1, 'hearth_loaf': 1, 'firepepper': 1}),
 ('swordfish_steak', 'Spicy swordfish steak', 70, {'cooked_swordfish': 1, 'firepepper': 1, 'starberry': 1}), ('berry_tart', 'Starberry tart', 74, {'starberry': 2, 'hearthwheat': 2}),
 ('shark_curry', 'Gloomshark curry', 80, {'cooked_shark': 1, 'firepepper': 2, 'sunmelon': 1}), ('lotus_tea', 'Voidlotus tea', 88, {'voidlotus': 2, 'marshmint': 1}),
 ('manta_feast', 'Manta feast', 92, {'cooked_manta': 1, 'voidlotus': 1, 'sunmelon': 1}), ('bloom_cake', 'Dawnbloom cake', 96, {'dawnbloom': 2, 'hearthwheat': 2, 'sunmelon': 1}),
 ('lantern_platter', 'Lanternfish platter', 99, {'cooked_lanternfish': 1, 'dawnbloom': 1, 'voidlotus': 1, 'starberry': 1})]
for did, DN, L, ins in DISHES:
    addi(id=did, name=DN, value=60 + L * 6, heal=round(heal(L) * 1.25) + 4, examine='A fine meal. It heals a lot.')
    addr(id=f'cook_{did}', name=DN, station='range', skill='cooking', reqLevel=L, xp=round(L * 4.5), inputs=ins, output=did, qty=1)

# ---------------------------------------------------------------- shops
def union(lst, new):
    for x in new:
        if x not in lst: lst.append(x)
npcs = {n['id']: n for n in cfg['npcs']}
raws = [f'raw_{f[0]}' for f in FISH]; cooks = [f'cooked_{f[0]}' for f in FISH]
fs = npcs['fisher']; union(fs['sells'], ['harpoon']); union(fs['buys'], ['harpoon'] + raws); union(fs['stores'], ['harpoon']); union(fs['storesTools'], ['harpoon'])
robes = [i for i in made['items'] if any(i.startswith(c[0] + '_') and not i.endswith('_cloth') for c in CLOTH)]; cloths = [c[0] + '_cloth' for c in CLOTH]
mg = npcs['mage']; union(mg['sells'], ['linen_cloth']); union(mg['buys'], cloths + robes); union(mg['stores'], cloths + robes)
fm = npcs['farmer']; hides = [h[0] for h in HIDES]; union(fm['buys'], hides + ['hide'] + cloths); union(fm['stores'], hides)
# guides (easy words)
g = guides['fisher']; g['chapters'] = [c for c in g['chapters'] if c['id'] != 'bigfish']
g['chapters'].append(dict(id='bigfish', title='Big fish', icon='harpoon', pages=[
 "Deep fish need a harpoon. [harpoon] I sell one.", "Mirecarp is level 22. Bogeel is 38. Deepbass is 46. Use a rod.", "Lobster is level 55. Swordfish 65. Shark 75. Use a harpoon. [raw_lobster]",
 "Manta is level 85. Lantern fish is 95. Brave fish!", "Cook them on a range. Big fish heal a lot. [cooked_shark]"]))
g['intro'] = g['intro'].replace('2 things', '3 things')
g = guides['mage']; g['chapters'] = [c for c in g['chapters'] if c['id'] != 'robes']
g['chapters'].append(dict(id='robes', title='Robes', icon='wool_robe_top', pages=[
 "Robes help your spells. [wool_robe_top] I sell linen cloth.", "Use a needle at the workbench. Sew hats, gloves and slippers.", "Robe bottoms and tops need more cloth.",
 "Better cloth drops from monsters. Wool is level 10. Cotton 20.", "Spider silk is 30. Wraith cloth 40. Ember weave 50. [spidersilk_cloth]", "Frost silk is 60. Storm silk 70. Dusk weave 80. Star weave 90."]))
g['intro'] = g['intro'].replace('2 things', '4 things')
save('config.json', cfg); save('guides.json', guides)
for nd in res['nodes']:
    if 'yield_' in nd: nd['yield'] = nd.pop('yield_')
save('items.json', items); save('recipes.json', recipes); save('resources.json', res); save('monsters.json', monsters)
json.dump(made, open(marker, 'w'), indent=1)
print({k: len(v) for k, v in made.items()})
