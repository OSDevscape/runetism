#!/usr/bin/env python3
"""Runetism 0.80 - drop tables + 29 new monsters + 6 new monster pets. Idempotent (safe to re-run).
 * monsters.json: every monster gets  table: {chance, cats:[{cat, weight, items:[{item,min,max,weight}]}]}
     step 1: roll `chance` -> step 2: pick a category by weight -> step 3: pick an item in that category by weight.
     Gear is tiered: a monster only drops items near its own level (higher level monster = higher level gear and items).
     Each monster has its own mix of categories and its own subset of items (not every item is on every table).
   `loot` keeps the always-there drops (gold, bones, hides, cloth, meat).  Gems and cosmic runes moved into the tables.
 * 29 new monsters (-> 100), their bones, slayer jobs and Deep Halls floors.   * config.json: 6 new monster pets (-> 30).
"""
import json, os, re, random, hashlib
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '06-Game_Data')
def load(f): return json.load(open(os.path.join(D, f)))
def save(f, o): json.dump(o, open(os.path.join(D, f), 'w'), indent=1); print('wrote', f)
def lerp(a, b, t): return a + (b - a) * t
mons = load('monsters.json'); byid = {m['id']: m for m in mons}
items = load('items.json'); iby = {i['id']: i for i in items}

# ---------------- 29 new monsters (easy -> hard) ----------------
NAMES = ['Pond Strider', 'Burrow Hare', 'Grub Swarm', 'Fern Imp', 'Sand Creeper', 'Chalk Brute', 'Hedge Wraith', 'Mire Moth', 'Ridge Hunter', 'Fog Specter',
 'Cave Howler', 'Tin Golem', 'Briar Ghoul', 'Swamp Wyrm', 'Bog Stalker', 'Lava Mimic', 'Frost Troll', 'Gloom Phantom', 'Dune Wyrm', 'Storm Moth',
 'Grave Revenant', 'Tide Reaver', 'Cinder Brute', 'Bone Howler', 'Void Wisp', 'Crystal Wyrm', 'Night Hunter', 'Doom Gaunt', 'Eclipse Seraph']
sid = lambda n: n.lower().replace(' ', '_')
NEWIDS = [sid(n) for n in NAMES]
if any(n in byid for n in NEWIDS[:1]) is False or any(n not in byid for n in NEWIDS):
    used = {m['level'] for m in mons}; free = [l for l in range(1, 100) if l not in used]
    pick = [free[round(i * (len(free) - 1) / (len(NAMES) - 1))] for i in range(len(NAMES))]
    BOSSES = {'hollow_warden', 'hollow_king'}
    base = sorted([m for m in mons if m['id'] not in BOSSES and 'loot' in m], key=lambda m: m['level'])
    def around(lst, lvl, key='level'):
        lo = [x for x in lst if x[key] <= lvl][-1] if any(x[key] <= lvl for x in lst) else lst[0]
        hi = next((x for x in lst if x[key] >= lvl), lst[-1]); t = 0 if hi[key] == lo[key] else (lvl - lo[key]) / (hi[key] - lo[key]); return lo, hi, t
    bones = sorted([(m['level'], l['item']) for m in base for l in m['loot'] if iby.get(l['item'], {}).get('bury')], key=lambda r: r[0])
    sl = load('slayer.json'); old = sorted([dict(t, level=byid[t['monster']]['level']) for t in sl['tasks'] if t['monster'] in byid], key=lambda t: t['level'])
    for lvl, name in zip(pick, NAMES):
        mid = sid(name)
        if mid in byid: continue
        lo, hi, t = around(base, lvl); m = {'id': mid, 'name': name, 'level': lvl}
        for k in ('hp', 'attack', 'strength', 'defence', 'atkBonus', 'strBonus', 'defBonus', 'maxHit', 'respawnTicks'): m[k] = max(1, round(lerp(lo[k], hi[k], t)))
        m['speed'] = lo['speed']; m['aggressive'] = lo['aggressive'] if lvl > 8 else False; m['xpMult'] = 1
        gl = [l for l in lo['loot'] if l['item'] == 'gold'][0]; ratio = lvl / max(1, lo['level'])
        bid = mid + '_bones'; bl = ([r for r in bones if r[0] <= lvl] or [bones[0]])[-1]; bh = next((r for r in bones if r[0] >= lvl), bones[-1])
        bt = 0 if bh[0] == bl[0] else (lvl - bl[0]) / (bh[0] - bl[0]); bury = round(lerp(iby[bl[1]]['bury'], iby[bh[1]]['bury'], bt) * (min(1, lvl / bl[0]) if lvl < bl[0] else 1) * (0.8 if lvl < bl[0] else 1), 2); val = max(1, round(lerp(iby[bl[1]]['value'], iby[bh[1]]['value'], bt)))
        it = {'id': bid, 'name': name + ' bones', 'value': val, 'examine': f'Left behind by a {name}.', 'bury': bury}; items.append(it); iby[bid] = it
        m['loot'] = [{'item': 'gold', 'min': max(1, round(gl['min'] * ratio)), 'max': max(1, round(gl['max'] * ratio)), 'chance': gl['chance']}, {'item': bid, 'min': 1, 'max': 1, 'chance': 1.0}]
        if lvl > 6: m['loot'].append({'item': 'hide', 'min': 1, 'max': 2 if lvl > 40 else 1, 'chance': 0.35})
        mons.append(m); byid[mid] = m
        slo, shi, st = around(old, lvl)
        sl['tasks'].append({'monster': mid, 'min': slo['min'], 'max': slo['max'], 'minCombat': max(5, lvl + 2), 'points': max(3, round(lerp(slo['points'], shi['points'], st))),
            'goldPerKill': max(3, round(lerp(slo['goldPerKill'], shi['goldPerKill'], st))), 'xpPerKill': max(8, round(lerp(slo['xpPerKill'], shi['xpPerKill'], st))), 'weight': slo.get('weight', 2)})
    save('slayer.json', sl)
    # Deep Halls: each new monster joins the floor whose monsters are closest to its level
    ly = load('layers.json')
    for mid in NEWIDS:
        lvl = byid[mid]['level']; best = min(range(len(ly['floors'])), key=lambda i: abs(sum(byid[r[0]]['level'] for r in ly['floors'][i]['roster'] if r[0] in byid) / len(ly['floors'][i]['roster']) - lvl))
        if not any(r[0] == mid for r in ly['floors'][best]['roster']): ly['floors'][best]['roster'].append([mid, 4])
    save('layers.json', ly)
    order = ['id', 'name', 'level', 'hp', 'attack', 'strength', 'defence', 'atkBonus', 'strBonus', 'defBonus', 'speed', 'aggressive', 'respawnTicks', 'xpMult', 'loot', 'maxHit']
    mons = [{k: m[k] for k in order if k in m} | {k: v for k, v in m.items() if k not in order} for m in mons]; byid = {m['id']: m for m in mons}

# bones must rise strictly with monster level: every new bone sits halfway between its level neighbours
rows = sorted([(m['level'], [l['item'] for l in m['loot'] if iby.get(l['item'], {}).get('bury')][0]) for m in mons if m['id'] != 'hollow_warden'], key=lambda r: r[0])
for k, (lv, bid) in enumerate(rows):
    if bid in {n + '_bones' for n in NEWIDS}:
        prv = iby[rows[k - 1][1]]['bury'] if k else 0; nxt = next((iby[r[1]]['bury'] for r in rows[k + 1:] if r[1] not in {n + '_bones' for n in NEWIDS}), prv + 2)
        iby[bid]['bury'] = round((prv + nxt) / 2, 2) if k else round(nxt * 0.8, 2)

# ---------------- the item pools, with a level for every item ----------------
METAL = {'bronze': 1, 'iron': 10, 'steel': 20, 'cinder': 30, 'gloom': 40, 'emberite': 50, 'voidsteel': 60, 'starsteel': 70, 'dawnsteel': 80, 'aether': 90, 'copper': 1, 'tin': 1, 'gold': 25}
GEM = {'sapphire': 10, 'emerald': 20, 'ruby': 30, 'diamond': 40, 'moonstone': 50, 'sunstone': 60, 'starstone': 70, 'voidstone': 80, 'dawnstone': 90}
RUNE = {'air_rune': 1, 'water_rune': 1, 'earth_rune': 1, 'fire_rune': 1, 'nature_rune': 20, 'cosmic_rune': 25, 'chaos_rune': 46, 'wrath_rune': 76}
JEW = {'tides': 15, 'gales': 15, 'embers': 15, 'bedrock': 15, 'moon': 50, 'sun': 60, 'star': 70, 'void': 80, 'dawn': 90}
CATS = ['weapons', 'armor', 'jewelry', 'runes', 'gems', 'ore', 'food', 'ammo']
pool = {c: [] for c in CATS}
for i in items:
    iid = i['id']; slot = i.get('slot')
    if i.get('cape') or i.get('outfit') or iid in ('wardens_edge',) or iid.startswith('quiver'): continue
    if slot in ('neck', 'ring'): 
        k = iid.split('_of_')[-1]
        if k in JEW: pool['jewelry'].append((iid, JEW[k]))
    elif slot == 'mainhand' or (slot == 'offhand' and i.get('ratk')):
        if re.match(r'^staff_(mist|dust|mud|smoke|steam|lava|chaos|wrath)$', iid): continue   # mixed-rune staffs are shop-only
        pool['weapons'].append((iid, i.get('reqLevel') or 1))
    elif slot and slot != 'ammo': pool['armor'].append((iid, i.get('reqLevel') or 1))
    elif iid in RUNE: pool['runes'].append((iid, RUNE[iid]))
    elif iid in GEM: pool['gems'].append((iid, GEM[iid]))
    elif re.search(r'_(ore|bar)$', iid):
        mt = iid.split('_')[0]
        if mt in METAL: pool['ore'].append((iid, METAL[mt] + (2 if iid.endswith('_bar') else 0)))
    elif i.get('heal') and not re.match(r'^(raw_|burnt)', iid) and not iid.endswith('_ration'): pool['food'].append((iid, min(99, round(i['heal'] * 1.3))))
    elif re.search(r'_arrow$', iid) and iid.split('_')[0] in METAL: pool['ammo'].append((iid, METAL[iid.split('_')[0]]))

BASE = {'weapons': 8, 'armor': 10, 'jewelry': 3, 'runes': 25, 'gems': 12, 'ore': 18, 'food': 20, 'ammo': 12}
THEME = [(('wolf', 'boar', 'hound', 'rat', 'bat', 'spider', 'hopper', 'hare', 'beetle', 'scarab', 'weaver', 'serpent', 'wyrm', 'drake', 'harpy', 'moth', 'skitter', 'leech', 'slime', 'crawler', 'swarm', 'strider', 'gnawer', 'beast', 'lurker', 'rattler'), {'food': 2.2, 'armor': 1.1, 'ammo': 1.4, 'runes': 0.6}),
         (('wraith', 'phantom', 'specter', 'banshee', 'reaver', 'reaper', 'wisp', 'revenant', 'seraph', 'gaunt', 'ghoul', 'wight', 'acolyte', 'mimic'), {'runes': 2.4, 'jewelry': 2.2, 'gems': 1.5, 'food': 0.5}),
         (('golem', 'knight', 'guard', 'warden', 'colossus', 'gargoyle', 'brute', 'troll', 'ogre', 'bandit', 'tyrant', 'king', 'lord', 'hunter', 'stalker'), {'weapons': 2.2, 'armor': 2.0, 'ore': 1.6, 'runes': 0.7}),
         (('imp', 'howler', 'creeper', 'gorger', 'bearer', 'walker', 'mimic'), {'gems': 2.0, 'ore': 1.8, 'runes': 1.2})]
def rngFor(mid): return random.Random(int(hashlib.sha256(('drops80:' + mid).encode()).hexdigest()[:12], 16))

def table(m):
    L, r = m['level'], rngFor(m['id']); lo, hi = L * 0.5 - 4, L + 3
    mult = {c: 1.0 for c in CATS}
    for words, mm in THEME:
        if any(w in m['id'] for w in words):
            for c, v in mm.items(): mult[c] *= v
    cats = []
    for c in CATS:
        band = [(i, lv) for i, lv in pool[c] if lo <= lv <= hi]
        if len(band) < 2: band = sorted(pool[c], key=lambda p: abs(p[1] - L))[:2]   # always something near its level
        if c == 'jewelry' and L < 12: continue
        if c in ('weapons', 'armor') and L < 1: continue
        # not all items on every table: each monster carries about half of what is in its level band
        keep = [p for p in band if r.random() < 0.55] or band[:1]
        if len(keep) < 2 and len(band) >= 2: keep = band[:2]
        # not every category either (but at least four, and a gear category stays on most tables)
        if c not in ('runes', 'food', 'ore') and r.random() < 0.22 and len(cats) + (len(CATS) - CATS.index(c)) > 4: continue
        # an item's weight falls with its value: a bronze dagger is far more common than an aether dagger (same for every category)
        vals = [max(1, iby[iid]['value']) for iid, lv in sorted(keep, key=lambda p: p[1])]
        raw = [v ** (-0.6 if c in ('weapons', 'armor') else -0.7) for v in vals]; mean = sum(raw) / len(raw)
        lo_, hi_ = {'weapons': (0.5, 1.8), 'armor': (0.8, 1.28)}.get(c, (0.3, 3.0))
        ws = [min(hi_, max(lo_, x / mean)) for x in raw]; mean = sum(ws) / len(ws); ws = [x / mean for x in ws]
        its = []
        for (iid, lv), w in zip(sorted(keep, key=lambda p: p[1]), ws):
            e = {'item': iid, 'weight': round(w, 3)}
            if c == 'runes': e.update(min=2 + L // 15, max=6 + L // 8)
            elif c == 'ammo': e.update(min=5 + L // 10, max=15 + L // 4)
            elif c in ('ore', 'food'): e.update(min=1, max=2 + L // 40)
            else: e.update(min=1, max=1)
            its.append(e)
        cats.append({'cat': c, 'weight': max(1, round(BASE[c] * mult[c] * (0.7 + 0.6 * r.random()))), 'items': its})
    # chance per kill of each category: weapons are about 1 in 190 per item, armor about 1 in 380 per item (270-500 with the value weighting),
    # everything else keeps its old share of a 35% table.  The table chance is the sum.
    old = sum(c['weight'] for c in cats); out = []
    for c in cats:
        n = len(c['items'])
        C = n / 190 if c['cat'] == 'weapons' else n / 380 if c['cat'] == 'armor' else 0.35 * c['weight'] / old
        out.append(dict(c, weight=round(C, 5)))
    tot = sum(c['weight'] for c in out)
    return {'chance': round(min(0.95, tot), 4), 'cats': out}

for m in mons:
    m['loot'] = [l for l in m['loot'] if l['item'] not in GEM and l['item'] != 'cosmic_rune']   # gems and runes now come from the table
    m['table'] = table(m)
save('monsters.json', mons)
save('items.json', items)

# ---------------- 6 new monster pets (24 -> 30) ----------------
c = load('config.json'); have = {d['monster'] for d in c['pets']['monsterDefs']}
for mid, nm, ch in [('burrow_hare', 'Burrow Bunny', 45), ('mire_moth', 'Mothlet', 70), ('swamp_wyrm', 'Wyrmling', 120), ('frost_troll', 'Frosty Mini', 170), ('void_wisp', 'Wisp Wee', 230), ('eclipse_seraph', 'Little Seraph', 320)]:
    if mid not in have and mid in byid: c['pets']['monsterDefs'].append({'id': 'mp_' + mid, 'name': nm, 'monster': mid, 'chance': ch})
save('config.json', c)
print('monsters', len(mons), 'monster pets', len(c['pets']['monsterDefs']))
