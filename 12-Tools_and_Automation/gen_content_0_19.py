#!/usr/bin/env python3
"""Runetism 0.19 content generator: fills the level gaps for ores, trees, metals, tools, bows, armour,
jewellery, spells, staffs, combo runes, seeds and monsters. Idempotent: it removes anything it made before
(ids listed in 06-Game_Data/_generated_0_19.json) and writes it again, so it is safe to re-run.
Also writes 02-Game_Client/web-prototype/content.js (art tables) and 12-Tools_and_Automation/gen_summary.txt."""
import json, os, math
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
D = os.path.join(ROOT, '06-Game_Data')
def load(f): return json.load(open(os.path.join(D, f)))
def save(f, d): json.dump(d, open(os.path.join(D, f), 'w'), indent=1, ensure_ascii=False); open(os.path.join(D, f), 'a').write('\n')

items = load('items.json'); recipes = load('recipes.json'); crops = load('crops.json'); spells = load('spells.json')
monsters = load('monsters.json'); res = load('resources.json'); cfg = load('config.json'); slayer = load('slayer.json')
marker = os.path.join(D, '_generated_0_19.json')
if os.path.exists(marker):  # undo a previous run
    old = json.load(open(marker))
    items = [i for i in items if i['id'] not in old['items']]
    recipes = [r for r in recipes if r['id'] not in old['recipes']]
    crops = [c for c in crops if c['id'] not in old['crops']]
    spells = [s for s in spells if s['id'] not in old['spells']]
    monsters = [m for m in monsters if m['id'] not in old['monsters']]
    res['nodes'] = [n for n in res['nodes'] if n['id'] not in old['nodes']]
    slayer['tasks'] = [t for t in slayer['tasks'] if t['monster'] not in old['monsters']]
made = dict(items=[], recipes=[], crops=[], spells=[], monsters=[], nodes=[])
def addi(**k):
    items.append(k); made['items'].append(k['id']); return k
def addr(**k):
    recipes.append(k); made['recipes'].append(k['id'])

# ---------------------------------------------------------------- metals
HIDE_OF = dict(steel='wolf_hide', cinder='ogre_hide', gloom='stalker_hide', emberite='drake_hide', voidsteel='hound_hide', starsteel='harpy_hide', dawnsteel='magma_hide', aether='serpent_hide')  # made in gen_content_0_20.py
# (id, Name, gear level, ore name, colour, oreSpecks)
METALS = [
 ('steel', 'Steel', 20, 'Steel', 0xb8c4d0), ('cinder', 'Cinder', 30, 'Cinder', 0xc2602a), ('gloom', 'Gloom', 40, 'Gloom', 0x5a5a8a),
 ('emberite', 'Emberite', 50, 'Emberite', 0xe8502a), ('voidsteel', 'Voidsteel', 60, 'Voidsteel', 0x6a2a9a), ('starsteel', 'Starsteel', 70, 'Starsteel', 0xe8e07a),
 ('dawnsteel', 'Dawnsteel', 80, 'Dawnsteel', 0xffa860), ('aether', 'Aether', 90, 'Aether', 0x7ae8ff)]
ATK = [9, 20, 33, 47, 62, 78, 95, 113, 132, 152]   # bronze, iron, then the 8 new tiers
DEFM = [1, 2.1, 3.4, 4.9, 6.5, 8.2, 10, 12, 14.2, 16.5]
VAL = [1, 2.3, 4.5, 8, 13, 20, 30, 45, 65, 90]
RSTR = [7, 10, 14, 19, 25, 32, 40, 49, 59, 70]
PIECES = [('helm', 'head', 'Helm', 5, 24, 3), ('legs', 'legs', 'Greaves', 9, 52, 6), ('body', 'body', 'Cuirass', 14, 60, 9), ('shield', 'offhand', 'Shield', 8, 36, 7)]
EX = {'steel': 'Cold and sharp.', 'cinder': 'Still warm from the forge.', 'gloom': 'Drinks the light.', 'emberite': 'Glows like a coal.',
      'voidsteel': 'Hums in the dark.', 'starsteel': 'Flecked with tiny stars.', 'dawnsteel': 'Shines like morning.', 'aether': 'Light as air, hard as stone.'}
for n, (mid, MN, L, _, col) in enumerate(METALS):
    t = n + 2  # index in ladders
    ore = mid + '_ore'; bar = mid + '_bar'; oreL = L + 5
    addi(id=ore, name=f'{MN} ore', value=round(16 * VAL[t] / 2.3), examine=EX[mid])
    addi(id=bar, name=f'{MN} bar', value=round(36 * VAL[t] / 2.3), examine=EX[mid])
    res['nodes'].append(dict(id=mid + '_rock', name=f'{MN} rock', skill='mining', tool='pickaxe', reqLevel=oreL, xp=round(35 + (oreL - 15) * 1.1, 1), yield_=ore, attemptTicks=min(8, 5 + t // 3), depleteChance=1.0, respawnTicks=15 + t * 4, verb='mine')); made['nodes'].append(mid + '_rock')
    addr(id=f'smelt_{mid}', name=f'{MN} bar', station='furnace', skill='smithing', reqLevel=oreL, xp=round(12.5 + (oreL - 15) * 1.0, 1), inputs={ore: 1}, output=bar, qty=1)
    # tools
    for tool, TN, ex in (('pickaxe', 'pickaxe', 'Bites rock faster.'), ('hatchet', 'hatchet', 'Bites wood faster.')):
        addi(id=f'{mid}_{tool}', name=f'{MN} {TN}', value=round(60 * VAL[t] / 2.3), tool=tool, tier=t + 1, examine=ex)
        addr(id=f'smith_{mid}_{tool}', name=f'{MN} {TN}', station='anvil', tool='hammer', skill='smithing', reqLevel=L + 5, xp=round(37.5 + L * 1.5, 1), inputs={bar: 2}, output=f'{mid}_{tool}', qty=1)
    # melee
    a = ATK[t]
    addi(id=f'{mid}_dagger', name=f'{MN} dagger', value=round(22 * VAL[t]), slot='mainhand', reqSkill='blade', reqLevel=L, atk=round(a * 0.5), str=round(a * 0.4), **{'def': 0}, speed=4, examine='Quick and sharp.')
    addi(id=f'{mid}_sword', name=f'{MN} sword', value=round(40 * VAL[t]), slot='mainhand', reqSkill='blade', reqLevel=L, atk=a, str=round(a * 0.9), **{'def': 0}, speed=5, examine=EX[mid])
    addr(id=f'smith_{mid}_dagger', name=f'{MN} dagger', station='anvil', tool='hammer', skill='smithing', reqLevel=L + 1, xp=round(12.5 + L * 0.9, 1), inputs={bar: 1}, output=f'{mid}_dagger', qty=1)
    addr(id=f'smith_{mid}_sword', name=f'{MN} sword', station='anvil', tool='hammer', skill='smithing', reqLevel=L + 4, xp=round(25 + L * 1.5, 1), inputs={bar: 2}, output=f'{mid}_sword', qty=1)
    for pid, slot, PN, base, bval, off in PIECES:
        nm = {'helm': f'{MN} helm', 'legs': f'{MN} greaves', 'body': f'{MN} cuirass', 'shield': f'{MN} shield'}[pid]
        addi(id=f'{mid}_{pid}', name=nm, value=round(bval * VAL[t]), slot=slot, reqSkill='guard', reqLevel=L, atk=0, str=0, **{'def': round(base * DEFM[t])}, examine=EX[mid])
        addr(id=f'smith_{mid}_{pid}', name=nm, station='anvil', tool='hammer', skill='smithing', reqLevel=L + off, xp=round((12.5 + L * 0.9) * {'helm': 1, 'legs': 1.6, 'body': 2.2, 'shield': 1.5}[pid], 1), inputs={bar: {'helm': 1, 'legs': 2, 'body': 3, 'shield': 2}[pid]}, output=f'{mid}_{pid}', qty=1)
    # arrows
    head = mid + '_arrowhead'
    addi(id=head, name=f'{MN} arrowheads', value=2, stack=True, examine='Sharp little tips.')
    addi(id=f'{mid}_arrow', name=f'{MN} arrows', value=round(2 * VAL[t] / 1.5), stack=True, ammo='arrow', rstr=RSTR[t], reqSkill='ranged', reqLevel=L, examine=f'{MN}-tipped arrows.')
    addr(id=f'smith_{mid}_arrowheads', name=f'{MN} arrowheads x15', station='anvil', skill='smithing', reqLevel=L + 2, xp=round(12.5 + L * 0.8, 1), inputs={bar: 1}, output=head, qty=15, tool='hammer')
    addr(id=f'fletch_{mid}_arrows', name=f'{MN} arrows x15', station='workbench', skill='fletching', reqLevel=L, xp=round(15 + L * 1.1, 1), inputs={'arrow_shaft': 15, head: 15}, output=f'{mid}_arrow', qty=15)
    # hide armour (hide + bar), crafted at the workbench
    for pid, slot, PN, base, bval, hides, bars, off in (('coif', 'head', 'coif', 2, 15, 1, 1, 0), ('vambraces', 'hands', 'vambraces', 3, 15, 1, 1, 2), ('boots', 'feet', 'boots', 3, 15, 1, 1, 4), ('legs', 'legs', 'chaps', 10, 45, 2, 1, 6), ('body', 'body', 'body', 13, 45, 3, 2, 8)):
        nm = f'{MN} hide {PN}'
        addi(id=f'{mid}_hide_{pid}', name=nm, value=round(bval * VAL[t] * 1.2), slot=slot, reqSkill='ranged', reqLevel=L, atk=0, str=0, **{'def': round(base * DEFM[t] * 0.9)}, examine='Light armour for archers.', ratk=max(1, round({'coif': 1, 'vambraces': 2, 'boots': 2, 'legs': 5, 'body': 6}[pid] * DEFM[t] * 0.9)))
        addr(id=f'craft_{mid}_hide_{pid}', name=nm, station='workbench', skill='crafting', reqLevel=L + off + 2, xp=round((12 + off * 4 + L * 0.9)), inputs={HIDE_OF[mid]: hides, bar: bars}, output=f'{mid}_hide_{pid}', qty=1, tool='needle')

# ---------------------------------------------------------------- trees / logs / bows
TREES = [('bogwillow', 'Bogwillow', 30, 0x5a7a4a), ('emberbark', 'Emberbark', 45, 0xb04a2a), ('gloomyew', 'Gloomyew', 60, 0x3a2a5a), ('starelm', 'Starelm', 75, 0xc8c0e0), ('dawnbirch', 'Dawnbirch', 90, 0xffd890)]
for n, (tid, TN, L, col) in enumerate(TREES):
    logs = tid + '_logs'; t = n + 2
    addi(id=logs, name=f'{TN} logs', value=round(12 * (n + 2.5) * 1.6), examine='Good wood.', burn=dict(level=L, xp=round(60 + (L - 15) * 3.4), ticks=220 + n * 30))
    res['nodes'].append(dict(id=tid + '_tree', name=f'{TN} tree', skill='woodcutting', tool='hatchet', reqLevel=L, xp=round(37.5 + (L - 15) * 1.9, 1), yield_=logs, attemptTicks=min(8, 5 + n // 2 + 1), depleteChance=min(0.5, 0.2 + n * 0.04), respawnTicks=14 + n * 5, verb='chop')); made['nodes'].append(tid + '_tree')
    for kind, kl, ratk, rng_, spd in (('shortbow', L, 8 + n * 0 , 7, 4), ('longbow', L + 5, 0, 9, 6)):
        pass
    for kind, kl, spd, rg in (('shortbow', L, 4, 7), ('longbow', L + 5, 6, 9)):
        ratk = round((28 if kind == 'longbow' else 20) * [1.35, 2, 2.8, 3.7, 4.7][n] * 1.0)
        base = f'{tid}_{kind}'; KN = 'shortbow' if kind == 'shortbow' else 'longbow'
        addi(id=base + '_u', name=f'{TN} {KN} (unstrung)', value=round(20 * (n + 3) * (2 if kind == 'longbow' else 1)), examine='It needs a string.')
        addi(id=base, name=f'{TN} {KN}', value=round(60 * (n + 3) * (2 if kind == 'longbow' else 1)), slot='mainhand', reqSkill='ranged', reqLevel=kl, atk=0, str=0, **{'def': 0}, examine='Fires arrows from a distance.', ratk=ratk, rstr=round(ratk / 14), speed=spd if False else spd, range=rg, ranged=True)
        addr(id=f'fletch_{base}_u', name=f'{TN} {KN} (unstrung)', station='workbench', skill='fletching', reqLevel=kl, xp=round(16.5 + kl * 0.8, 1), inputs={logs: 1}, output=base + '_u', qty=1, tool='knife')
        addr(id=f'fletch_{base}', name=f'{TN} {KN}', station='workbench', skill='fletching', reqLevel=kl, xp=round(16.5 + kl * 0.8, 1), inputs={base + '_u': 1, 'bowstring': 1}, output=base, qty=1)
    addr(id=f'fletch_shafts_{tid}', name='Arrow shafts x30', station='workbench', skill='fletching', reqLevel=L, xp=round(10 + L * 0.2, 1), inputs={logs: 1}, output='arrow_shaft', qty=30, tool='knife')

# ---------------------------------------------------------------- gems / jewellery
GEMS = [('moonstone', 'Moonstone', 50, 'moon', 'Moon', 'matk', 0xd8e8ff), ('sunstone', 'Sunstone', 60, 'sun', 'Suns', 'melee', 0xffc030),
        ('starstone', 'Starstone', 70, 'star', 'Stars', 'ranged', 0xfff088), ('voidstone', 'Voidstone', 80, 'void', 'the Void', 'def', 0x8a30d0), ('dawnstone', 'Dawnstone', 90, 'dawn', 'Dawn', 'all', 0xffa0a0)]
COMBO = ['mist', 'dust', 'mud', 'smoke', 'steam', 'lava']
for n, (gid, GN, L, short, TH, kind, col) in enumerate(GEMS):
    addi(id=f'uncut_{gid}', name=f'Uncut {gid}', value=60 + n * 40, examine='A rough stone. A chisel would reveal it.')
    addi(id=gid, name=GN, value=200 + n * 150, examine=f'A cut and polished {gid}.')
    res['nodes'].append(dict(id=gid + '_rock', name=f'{GN} gem rock', skill='mining', tool='pickaxe', reqLevel=L, xp=round(70 + n * 15, 1), yield_=f'uncut_{gid}', attemptTicks=8, depleteChance=1.0, respawnTicks=50 + n * 10, verb='mine')); made['nodes'].append(gid + '_rock')
    addr(id=f'cut_{gid}', name=f'Cut {gid}', station='workbench', skill='crafting', reqLevel=L - 2, xp=round(90 + n * 25), inputs={f'uncut_{gid}': 1}, output=gid, qty=1, tool='chisel')
    for form, tool, off in (('ring', 'ring_mould', 0), ('amulet', 'amulet_mould', 3)):
        pid = f'{gid}_{form}'; en = f'{form}_of_{short}' if form == 'ring' else f'amulet_of_{short}'
        slot = 'ring' if form == 'ring' else 'neck'; mult = 1 if form == 'ring' else 1.6
        addi(id=pid, name=f'{GN} {form}', value=round((300 + n * 150) * (1 if form == 'ring' else 1.1)), gem=gid, enchantsTo=en, examine=f'A gold {form} set with a {gid}. Plain until enchanted.')
        s = dict(atk=0, str=0, **{'def': 0})
        b = round((8 + n * 3) * mult)
        if kind == 'matk': s['matk'] = b
        elif kind == 'melee': s['atk'] = b // 2 + 2; s['str'] = b // 2 + 2
        elif kind == 'ranged': s['ratk'] = b; s['rstr'] = max(2, b // 3)
        elif kind == 'def': s['def'] = round(b * 2.2)
        else: s['atk'] = b // 3; s['str'] = b // 3; s['def'] = b; s['matk'] = b // 2; s['ratk'] = b // 2
        addi(id=en, name=f'{form.capitalize()} of {TH}', value=round((900 + n * 400) * (1 if form == 'ring' else 1.1)), slot=slot, examine=f'An enchanted {form}. The {gid} glows from within.', **s)
        addr(id=f'craft_{pid}', name=f'{GN} {form}', station='furnace', skill='crafting', reqLevel=L + off, xp=round(100 + n * 25 + off * 5), inputs={'gold_bar': 1, gid: 1}, output=pid, qty=1, tool=tool)
    cmb = COMBO[n]  # enchant spells need cosmic + a combo rune
    spells.append(dict(id=f'enchant_{gid}', name=f'Enchant {GN}', type='enchant', level=L - 3, runes={'cosmic': 1, cmb: 2 + n // 2}, xp=round(80 + n * 15, 1), gem=gid)); made['spells'].append(f'enchant_{gid}')

# ---------------------------------------------------------------- runes: combo runes + staffs + spells
ELEM = [('air', 'Air', 'wind', 'Gale'), ('water', 'Water', 'water', 'Tide'), ('earth', 'Earth', 'earth', 'Stone'), ('fire', 'Fire', 'fire', 'Ember')]
COMBOS = [('mist', 'Mist', ['air', 'water'], 20, 'A cool grey fog.'), ('dust', 'Dust', ['air', 'earth'], 30, 'Gritty and dry.'), ('mud', 'Mud', ['water', 'earth'], 40, 'Wet and sticky.'),
          ('smoke', 'Smoke', ['air', 'fire'], 50, 'Hot, grey and curly.'), ('steam', 'Steam', ['water', 'fire'], 60, 'Hisses and puffs.'), ('lava', 'Lava', ['earth', 'fire'], 70, 'Slow, red and hot.')]
for cid, CN, parts, L, ex in COMBOS:
    addi(id=cid + '_rune', name=f'{CN} rune', value=14 + L // 4, stack=True, rune=cid, examine=ex)
# staffs: element tiers + combo staffs
STAFFS = [('battle', 'Battle', 20, 22), ('arch', 'Arch', 45, 38), ('storm', 'Storm', 70, 58), ('star', 'Star', 90, 80)]
for pre, PN, L, matk in STAFFS:
    for el, EN, _, _ in ELEM:
        addi(id=f'{pre}staff_{el}', name=f'{PN} {EN.lower()} staff', value=80 + L * 18, slot='mainhand', reqSkill='magic', reqLevel=L, atk=1, str=1, **{'def': 0}, examine=f'Never runs out of {el} runes.', matk=matk, speed=5, infinite=el)
for cid, CN, parts, L, ex in COMBOS:
    addi(id=f'staff_{cid}', name=f'{CN} staff', value=60 + L * 25, slot='mainhand', reqSkill='magic', reqLevel=L, atk=1, str=1, **{'def': 0}, examine=f'Never runs out of {cid} runes.', matk=14 + L // 2 + 4, speed=5, infinite=cid)
def mx(level, mult=1.0): return round((2 + level * 0.55) * mult)
for tier, (TN, base_lvls, nrunes) in {'blast': ('Blast', [41, 47, 53, 59], 3), 'wave': ('Wave', [65, 71, 77, 83], 4), 'surge': ('Surge', [87, 91, 95, 99], 5)}.items():
    for (el, EN, w, _), lv in zip(ELEM, base_lvls):
        nm = f'{w.capitalize()} {TN}'
        r = {el: nrunes + 1}
        other = {'air': 'water', 'water': 'earth', 'earth': 'fire', 'fire': 'air'}[el]
        r[other] = nrunes if tier != 'blast' else nrunes
        r = {el: nrunes + 2, other: nrunes}
        spells.append(dict(id=f'{w}_{tier}', name=nm, type='combat', level=lv, runes=r, max=mx(lv), xp=round(lv * 0.9, 1), element=el)); made['spells'].append(f'{w}_{tier}')
for (cid, CN, parts, L, ex), lv in zip(COMBOS, [24, 32, 36, 44, 52, 58]):
    spells.append(dict(id=f'{cid}_burst', name=f'{CN} Burst', type='combat', level=lv, runes={cid: 3, 'cosmic': 0} if False else {cid: 3}, max=mx(lv, 1.1), xp=round(lv * 0.9, 1), element=parts[1] if cid != 'mist' else 'water')); made['spells'].append(f'{cid}_burst')
for (cid, CN, parts, L, ex), lv in zip(COMBOS, [62, 68, 74, 80, 86, 92]):
    spells.append(dict(id=f'{cid}_barrage', name=f'{CN} Barrage', type='combat', level=lv, runes={cid: 5, parts[0]: 2}, max=mx(lv, 1.25), xp=round(lv * 1.0, 1), element=parts[1] if cid != 'mist' else 'water')); made['spells'].append(f'{cid}_barrage')

# ---------------------------------------------------------------- seeds / crops
CROPS = [('cabbage', 'Marshcabbage', 'marshcabbage', 'seed_cabbage', 30), ('pumpkin', 'Gloompumpkin', 'gloompumpkin', 'seed_pumpkin', 38), ('beet', 'Emberbeet', 'emberbeet', 'seed_beet', 46),
         ('squash', 'Moonsquash', 'moonsquash', 'seed_squash', 54), ('pepper', 'Firepepper', 'firepepper', 'seed_pepper', 62), ('berry', 'Starberry', 'starberry', 'seed_berry', 70),
         ('melon', 'Sunmelon', 'sunmelon', 'seed_melon', 78), ('lotus', 'Voidlotus', 'voidlotus', 'seed_lotus', 86), ('bloom', 'Dawnbloom', 'dawnbloom', 'seed_bloom', 94)]
for n, (cid, CN, prod, seed, L) in enumerate(CROPS):
    addi(id=seed, name=f'{CN} seed', value=8 + n * 6, stack=True, examine='Plant it in a farm plot.')
    addi(id=prod, name=CN, value=10 + n * 9, examine='Fresh from the plot.')
    crops.append(dict(id=cid, name=CN, seed=seed, produce=prod, reqLevel=L, growSeconds=180 + n * 45, plantXp=round(20 + (L - 22) * 1.1), harvestXp=round(24 + (L - 22) * 1.4), yieldMin=3, yieldMax=5)); made['crops'].append(cid)

# ---------------------------------------------------------------- monsters (each with its own bones)
MON = [  # id, Name, level, aggressive, bone name
 ('reed_hopper', 'Reed Hopper', 4, False, 'hopper_bones'), ('thorn_wolf', 'Thorn Wolf', 8, False, 'wolf_bones'), ('cinder_imp', 'Cinder Imp', 14, False, 'imp_bones'),
 ('basin_bandit', 'Basin Bandit', 20, False, 'bandit_bones'), ('hollow_ghoul', 'Hollow Ghoul', 24, True, 'ghoul_bones'), ('ridge_ogre', 'Ridge Ogre', 28, False, 'ogre_bones'),
 ('barrow_wight', 'Barrow Wight', 32, True, 'wight_bones'), ('iron_revenant', 'Iron Revenant', 36, True, 'revenant_bones'), ('pale_stalker', 'Pale Stalker', 40, True, 'stalker_bones'),
 ('cinder_drake', 'Cinder Drake', 47, True, 'drake_bones'),
 ('frost_banshee', 'Frost Banshee', 53, True, 'banshee_bones'), ('blight_hound', 'Blight Hound', 56, True, 'hound_bones'), ('obsidian_guard', 'Obsidian Guard', 60, True, 'obsidian_bones'),
 ('crypt_lord', 'Crypt Lord', 64, True, 'cryptlord_bones'), ('storm_harpy', 'Storm Harpy', 68, True, 'harpy_bones'), ('magma_beast', 'Magma Beast', 72, True, 'magma_bones'),
 ('dusk_reaper', 'Dusk Reaper', 76, True, 'reaper_bones'), ('bone_colossus', 'Bone Colossus', 80, True, 'colossus_bones'), ('star_phantom', 'Star Phantom', 84, True, 'phantom_bones'),
 ('dread_knight', 'Dread Knight', 88, True, 'dread_bones'), ('abyss_serpent', 'Abyss Serpent', 92, True, 'serpent_bones'), ('elder_wraith', 'Elder Wraith', 96, True, 'elder_bones'),
 ('hollow_king', 'The Hollow King', 99, True, 'king_bones')]
LOOT_GEM = lambda L: 'sapphire' if L < 25 else 'emerald' if L < 35 else 'ruby' if L < 48 else 'diamond' if L < 62 else 'moonstone' if L < 72 else 'sunstone' if L < 80 else 'starstone' if L < 88 else 'voidstone' if L < 95 else 'dawnstone'
PTS = [(2, 4.5), (6, 7), (10, 10), (12, 12), (16, 15), (18, 20), (22, 26), (26, 32), (34, 45), (38, 55), (44, 70), (50, 90), (99, 330)]
def bury_xp(L):
    for (a, x), (b, y) in zip(PTS, PTS[1:]):
        if a <= L <= b: return round(x + (y - x) * (L - a) / (b - a) + (0.5 if L not in (a, b) else 0.0) * 0 + 0.1 * L / 99, 1)
for mid, MN, L, aggr, bone in MON:
    boss = mid == 'hollow_king'
    hp = round(6 + (L - 2) * 4.0) * (3 if boss else 1)
    att = round(L * 0.85 if L < 10 else L * 1.04); bon = round(max(0, L - 10) * 0.85)
    mh = round(1 + L * 0.38) + (6 if boss else 0)
    loot = [dict(item='gold', min=round(L * 1.4), max=round(L * 3.4), chance=0.9), dict(item=bone, min=1, max=1, chance=1.0)]
    if L >= 20: loot.append(dict(item='hide', min=1, max=2, chance=0.35))
    if L >= 14: loot.append(dict(item=LOOT_GEM(L), min=1, max=1, chance=0.06 if not boss else 0.5))
    if L >= 40: loot.append(dict(item='cosmic_rune', min=2, max=6, chance=0.15))
    monsters.append(dict(id=mid, name=MN, level=L, hp=hp, attack=att, strength=att, defence=round(L * 0.9), atkBonus=bon, strBonus=round(bon * 1.05), defBonus=round(bon * 0.9), speed=5 if L < 30 else 4, aggressive=aggr, respawnTicks=30 + L if not boss else 600, xpMult=1, loot=loot, maxHit=mh)); made['monsters'].append(mid)
    addi(id=bone, name=bone.replace('_', ' ').capitalize(), value=4 + L // 3, examine='Bury it for Prayer XP.', bury=bury_xp(L))
    slayer['tasks'].append(dict(monster=mid, min=8 if not boss else 1, max=15 if not boss else 3, minCombat=L, points=round(4 + L * 0.5), goldPerKill=round(L * 0.6), xpPerKill=round(12 + L * 2.2), weight=max(1, 4 - L // 30))) if not boss else None

# ---------------------------------------------------------------- write

# ---------------------------------------------------------------- shops (union, so re-running changes nothing)
def union(lst, new):
    for x in new:
        if x not in lst: lst.append(x)
ids = lambda pred: [i['id'] for i in items if pred(i)]
npcs = {n['id']: n for n in cfg['npcs']}
new = set(made['items'])
ores = [m[0] + '_ore' for m in METALS]; picks = [m[0] + '_pickaxe' for m in METALS]; hats = [m[0] + '_hatchet' for m in METALS]
uncuts = ['uncut_' + g[0] for g in GEMS]; logs = [t[0] + '_logs' for t in TREES]
bows = [i for i in made['items'] if i.endswith('bow')]; arrows = [m[0] + '_arrow' for m in METALS]
mg = npcs['miner']; union(mg['buys'], ores + picks + uncuts); union(mg['stores'], picks); union(mg['storesTools'], picks)
wc = npcs['woodcutter']; union(wc['buys'], hats + logs + bows + arrows); union(wc['stores'], hats + bows + arrows); union(wc['storesTools'], hats)
mgc = npcs['mage']; mrunes = [c[0] + '_rune' for c in COMBOS]; mstaffs = [i for i in made['items'] if 'staff' in i]
union(mgc['sells'], mrunes + mstaffs); union(mgc['buys'], mrunes + mstaffs); union(mgc['stores'], mrunes + mstaffs)
fm = npcs['farmer']; seeds = [c[3] for c in CROPS]; prods = [c[2] for c in CROPS]
union(fm['sells'], seeds); union(fm['buys'], seeds + prods); union(fm['stores'], seeds)
save('config.json', cfg)
# resources: the key is yield in game data
for nd in res['nodes']:
    if 'yield_' in nd: nd['yield'] = nd.pop('yield_')
save('items.json', items); save('recipes.json', recipes); save('crops.json', crops); save('spells.json', spells); save('monsters.json', monsters); save('resources.json', res); save('slayer.json', slayer)
json.dump(made, open(marker, 'w'), indent=1)
print({k: len(v) for k, v in made.items()})
