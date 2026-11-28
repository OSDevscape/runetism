#!/usr/bin/env python3
"""Runetism 0.26 - two layers. Idempotent; run AFTER gen_regions_0_22.py / gen_realm_0_25.py.
 * config.json: mapSize 512, hometown coordinates move +96,+96 (to the middle of the 256x256 surface)
 * regions.json: twelve regions around the central basin, ponds everywhere, monster counts doubled
 * monsters.json + slayer.json: 35 new monsters (levels in between the old ones) and their slayer jobs
 * layers.json: which monsters live on each of the 60 Deep Halls floors
 * guides.json: the dungeon chapter
"""
import json, os, math
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '06-Game_Data')
def load(f): return json.load(open(os.path.join(D, f)))
def save(f, o): json.dump(o, open(os.path.join(D, f), 'w'), indent=1); print('wrote', f)

# ---------- config ----------
OFF = 96
c = load('config.json')
if c.get('layout') != 2:
    c['layout'] = 2
    c['mapSize'] = 512
    c['spawn'] = {'x': c['spawn']['x'] + OFF, 'y': c['spawn']['y'] + OFF}
    c['shop']['x'] += OFF; c['shop']['y'] += OFF
    for n in c['npcs']: n['x'] += OFF; n['y'] += OFF
save('config.json', c)

# ---------- monsters ----------
mons = load('monsters.json'); byid = {m['id']: m for m in mons}
NEW = [(3, 'mud_crawler', 'Mud Crawler'), (5, 'dusk_moth', 'Dusk Moth'), (7, 'tunnel_rat', 'Tunnel Rat'), (9, 'root_creeper', 'Root Creeper'),
 (11, 'cave_slime', 'Cave Slime'), (13, 'bone_rattler', 'Bone Rattler'), (15, 'gravel_imp', 'Gravel Imp'), (17, 'web_lurker', 'Web Lurker'),
 (19, 'mine_phantom', 'Mine Phantom'), (21, 'lantern_ghoul', 'Lantern Ghoul'), (23, 'stone_beetle', 'Stone Beetle'), (25, 'ink_stalker', 'Ink Stalker'),
 (27, 'mossback_troll', 'Mossback Troll'), (29, 'candle_wraith', 'Candle Wraith'), (31, 'tomb_scarab', 'Tomb Scarab'), (33, 'salt_revenant', 'Salt Revenant'),
 (35, 'pit_howler', 'Pit Howler'), (37, 'hollow_mimic', 'Hollow Mimic'), (39, 'ash_gorger', 'Ash Gorger'), (42, 'rime_crawler', 'Rime Crawler'),
 (45, 'smoke_wisp', 'Smoke Wisp'), (48, 'basalt_brute', 'Basalt Brute'), (51, 'gale_specter', 'Gale Specter'), (54, 'crystal_stalker', 'Crystal Stalker'),
 (58, 'venom_weaver', 'Venom Weaver'), (62, 'thunder_hound', 'Thunder Hound'), (66, 'obsidian_wyrm', 'Obsidian Wyrm'), (70, 'night_gaunt', 'Night Gaunt'),
 (74, 'plague_bearer', 'Plague Bearer'), (78, 'soul_reaver', 'Soul Reaver'), (82, 'ember_tyrant', 'Ember Tyrant'), (86, 'void_weaver', 'Void Weaver'),
 (90, 'abyss_hunter', 'Abyss Hunter'), (94, 'dread_seraph', 'Dread Seraph'), (97, 'eclipse_beast', 'Eclipse Beast')]
BOSSES = {'hollow_warden', 'hollow_king'}
base = sorted([m for m in mons if m['id'] not in {n[1] for n in NEW} and m['id'] not in BOSSES], key=lambda m: m['level'])
def lerp(a, b, t): return a + (b - a) * t
def around(lst, lvl, key='level'):
    lo = [x for x in lst if x[key] <= lvl][-1] if any(x[key] <= lvl for x in lst) else lst[0]
    hi = next((x for x in lst if x[key] >= lvl), lst[-1])
    t = 0 if hi[key] == lo[key] else (lvl - lo[key]) / (hi[key] - lo[key]); return lo, hi, t
for lvl, mid, name in NEW:
    if mid in byid: continue
    lo, hi, t = around(base, lvl)
    m = {'id': mid, 'name': name, 'level': lvl}
    for k in ('hp', 'attack', 'strength', 'defence', 'atkBonus', 'strBonus', 'defBonus', 'maxHit', 'respawnTicks'): m[k] = max(1, round(lerp(lo[k], hi[k], t)))
    m['speed'] = lo['speed']; m['aggressive'] = lo['aggressive'] if lvl > 8 else False; m['xpMult'] = 1
    ratio = lvl / max(1, lo['level'])
    m['loot'] = [dict(l, **({'min': max(1, round(l['min'] * ratio)), 'max': max(1, round(l['max'] * ratio))} if l['item'] == 'gold' else {})) for l in lo['loot']]
    mons.append(m); byid[mid] = m
order = ['id', 'name', 'level', 'hp', 'attack', 'strength', 'defence', 'atkBonus', 'strBonus', 'defBonus', 'speed', 'aggressive', 'respawnTicks', 'xpMult', 'loot', 'maxHit']
mons = [{k: m[k] for k in order if k in m} | {k: v for k, v in m.items() if k not in order} for m in mons]
byid = {m['id']: m for m in mons}
# ---------- bones: every monster has its own bones; Prayer XP rises with level ----------
items = load('items.json'); iby = {i['id']: i for i in items}
newids = {n[1] for n in NEW}
rows = sorted([(m['level'], [l['item'] for l in m['loot'] if iby.get(l['item'], {}).get('bury')][0]) for m in mons if m['id'] not in newids and m['id'] != 'hollow_warden'], key=lambda r: r[0])
def bone_at(lvl):
    lo = [r for r in rows if r[0] <= lvl][-1]; hi = next(r for r in rows if r[0] >= lvl); t = 0 if hi[0] == lo[0] else (lvl - lo[0]) / (hi[0] - lo[0])
    return round(lerp(iby[lo[1]]['bury'], iby[hi[1]]['bury'], t), 2), max(1, round(lerp(iby[lo[1]]['value'], iby[hi[1]]['value'], t)))
for lvl, mid, name in NEW:
    bid = mid + '_bones'; bury, val = bone_at(lvl)
    if bid not in iby:
        it = {'id': bid, 'name': name + ' bones', 'value': val, 'examine': f'Left behind by a {name}.', 'bury': bury}; items.append(it); iby[bid] = it
    for l in byid[mid]['loot']:
        if iby.get(l['item'], {}).get('bury'): l['item'] = bid
save('items.json', items)
save('monsters.json', mons)

# ---------- slayer jobs ----------
sl = load('slayer.json'); have = {t['monster'] for t in sl['tasks']}
old = sorted([dict(t, level=byid[t['monster']]['level']) for t in sl['tasks'] if t['monster'] not in {n[1] for n in NEW}], key=lambda t: t['level'])
for lvl, mid, name in NEW:
    if mid in have: continue
    lo, hi, t = around(old, lvl)
    sl['tasks'].append({'monster': mid, 'min': lo['min'], 'max': lo['max'], 'minCombat': lvl + 2, 'points': max(3, round(lerp(lo['points'], hi['points'], t))),
        'goldPerKill': max(3, round(lerp(lo['goldPerKill'], hi['goldPerKill'], t))), 'xpPerKill': max(8, round(lerp(lo['xpPerKill'], hi['xpPerKill'], t))), 'weight': lo.get('weight', 2)})
for t in sl['tasks']:
    for lvl, mid, name in NEW:
        if t['monster'] == mid: t['minCombat'] = lvl + 2   # a fresh character (combat 3) only qualifies for skitters
save('slayer.json', sl)

# ---------- regions ----------
rg = load('regions.json')
if rg.get('layout') != 2:
    CELLS = {'moor': [1, 0], 'badlands': [2, 0], 'jungle': [0, 1], 'desert': [0, 2], 'meadow': [3, 1], 'coast': [3, 2], 'tundra': [1, 3], 'deepwood': [2, 3],
             'highlands': [0, 0], 'volcano': [3, 0], 'gulch': [0, 3], 'swamp': [3, 3]}
    ids = {r['id'] for r in rg['regions']}
    if 'meadow' not in ids:
        rg['regions'].append(dict(id='meadow', name='Sunmeadow Downs', cell=[3, 1], ground='.', blobs=[dict(ch='^', n=5, r=[2, 4])],
            monsters=[['reed_hopper', 4], ['thornhide_boar', 4], ['thorn_wolf', 3], ['marsh_skitter', 3], ['cinder_imp', 3]]))
    if 'badlands' not in ids:
        rg['regions'].append(dict(id='badlands', name='Ironback Badlands', cell=[2, 0], ground='r', blobs=[dict(ch='m', n=5, r=[2, 4])], ruins=4,
            monsters=[['ridge_ogre', 4], ['hollow_ghoul', 4], ['rust_golem', 4], ['crypt_spider', 3], ['basin_bandit', 3]]))
    for r in rg['regions']:
        r['cell'] = CELLS[r['id']]
        r.pop('nodes', None); r.pop('trees', None); r.pop('fish', None)   # trees, rocks and fish are placed over the whole surface by tier (world.js)
        r['monsters'] = [[d, n * 2] for d, n in r['monsters']]
        r['blobs'] = [b for b in r.get('blobs', []) if b['ch'] != '~'] + [dict(ch='~', n=4, r=[3, 5])]
        if r['id'] == 'coast': r['sea'] = 'e'
    rg.pop('links', None); rg.pop('corridor', None); rg['layout'] = 2
save('regions.json', rg)

# ---------- layers.json: the Deep Halls ----------
GATE = [[0, 0], [7, 0], [7, 7], [0, 7], [2, 2], [5, 5], [5, 2], [2, 5]]
def spiral():
    out = []
    for r in range(3):
        a, b = r, 7 - r
        out += [[x, a] for x in range(a, b + 1)] + [[b, y] for y in range(a + 1, b + 1)] + [[x, b] for x in range(b - 1, a - 1, -1)] + [[a, y] for y in range(b - 1, a, -1)]
    return out
chain = [c for c in spiral() if c not in GATE]   # the 8 altar-room squares are not dungeon floors
ladder = sorted([m for m in mons if m['id'] not in BOSSES], key=lambda m: m['level'])
floors = []
for j in range(len(chain)):
    s = round(j * (len(ladder) - 3) / (len(chain) - 1)); w = ladder[s:s + 3]
    ros = [[w[0]['id'], 5], [w[1]['id'], 5], [w[2]['id'], 4]]
    if j == 0: ros = [[w[0]['id'], 6], [w[1]['id'], 6], [w[2]['id'], 4]]
    floors.append({'roster': ros})
wi = next(i for i in range(len(chain)) if any(byid[m]['level'] >= 27 for m, _ in floors[i]['roster']))
floors[wi]['roster'].append(['hollow_warden', 1]); floors[-1]['roster'].append(['hollow_king', 1])
save('layers.json', {'floors': floors, 'chain': chain, 'roomSlots': GATE})

# ---------- guides ----------
g = load('guides.json')
for ch in g['slayer']['chapters']:
    if ch['id'] == 'dungeon':
        ch['pages'] = ['The dungeon is a maze with 52 floors. It is by me, past the cellar door.',
            'Click the stairs down to go in.', 'Find the middle of the maze. The stairs down are there.',
            'Each floor has tougher monsters. Be careful!', 'Near the start of each floor are stairs up. And a rope!',
            'Climb the rope. You pop out at the top. A fast way home.',
            'Rune rooms are not here. Use Zephyr\'s portal to find them.']
save('guides.json', g)
