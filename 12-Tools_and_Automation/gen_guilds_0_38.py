"""0.38: guild rooms are half the size (16x12), heavily decorated, with ONE spiral staircase per floor (a pop-up asks up or down).
Rewrites 06-Game_Data/guilds.json and moves the guild NPCs. Run from the repo root."""
import json
old = json.load(open('06-Game_Data/guilds.json'))
W, H = 16, 12
G = {'region': {'x0': 320, 'y0': 40, 'colStep': 20, 'rowStep': 16, 'w': W, 'h': H},
     'stairs': {'at': [13, 2], 'arrive': [13, 3], 'door': [8, 11], 'banner': [8, 1]}, 'buildings': [], 'keepClear': old['keepClear']}
RUG = [[5, 3, 10, 9, 'u'], [6, 4, 9, 8, 'k']]          # blue rug with a red middle
FLOORS = {  # (name, icon, npcs, stations, themed decor)
 'gatherers': {
  'ground': ('Woodcutting Guild', 'woodcutting', [['woodcutter', 8, 5]], [], [['logpile', 2, 9], ['logpile', 4, 9], ['logpile', 11, 9], ['logpile', 13, 9], ['rack', 1, 6, 'e'], ['rack', 14, 6, 'w'], ['sack', 3, 7], ['sack', 12, 7], ['crate', 2, 8], ['barrel', 13, 8]]),
  'up': ('Mining Guild', 'mining', [['miner', 8, 5]], [], [['orepile', 2, 9], ['orepile', 4, 9], ['orepile', 11, 9], ['orepile', 13, 9], ['rack', 1, 6, 'e'], ['rack', 14, 6, 'w'], ['crate', 3, 7], ['crate', 12, 7], ['barrel', 2, 8], ['sack', 13, 8]]),
  'basement': ('Fishing Guild', 'fishing', [['fisher', 8, 5]], [], [['fishrack', 2, 9], ['fishrack', 4, 9], ['fishrack', 11, 9], ['fishrack', 13, 9], ['barrel', 1, 6], ['barrel', 14, 6], ['barrel', 3, 7], ['crate', 12, 7], ['sack', 2, 8], ['sack', 13, 8]])},
 'makers': {
  'ground': ('Smithing Guild', 'smithing', [], [['furnace', 5, 5], ['anvil', 11, 5]], [['rack', 1, 6, 'e'], ['rack', 14, 6, 'w'], ['orepile', 2, 9], ['orepile', 13, 9], ['crate', 4, 9], ['barrel', 11, 9], ['brazier', 4, 3], ['brazier', 11, 3], ['sack', 3, 7], ['sack', 12, 7]]),
  'up': ('Cooking Guild', 'cooking', [], [['range', 5, 5], ['range', 11, 5]], [['table', 3, 9], ['table', 12, 9], ['stool', 2, 9], ['stool', 4, 9], ['stool', 11, 9], ['stool', 13, 9], ['barrel', 1, 6], ['barrel', 14, 6], ['sack', 3, 7], ['crate', 12, 7], ['brazier', 4, 3], ['brazier', 11, 3]]),
  'basement': ('Firemaking Guild', 'firemaking', [], [], [['brazier', 5, 3], ['brazier', 10, 3], ['brazier', 5, 9], ['brazier', 10, 9], ['logpile', 2, 9], ['logpile', 4, 9], ['logpile', 11, 9], ['logpile', 13, 9], ['sack', 3, 7], ['sack', 12, 7], ['crate', 2, 6], ['barrel', 13, 6]])},
 'growers': {
  'ground': ('Farming Guild', 'farming', [['farmer', 8, 5]], [], [['plant', 2, 9], ['plant', 4, 9], ['plant', 11, 9], ['plant', 13, 9], ['plant', 1, 6], ['plant', 14, 6], ['sack', 3, 7], ['sack', 12, 7], ['sack', 2, 8], ['crate', 13, 8], ['barrel', 3, 3]]),
  'up': ('Fletching Guild', 'fletching', [], [['workbench', 5, 5], ['workbench', 11, 5]], [['rack', 1, 6, 'e'], ['rack', 14, 6, 'w'], ['logpile', 2, 9], ['logpile', 13, 9], ['sack', 4, 9], ['sack', 11, 9], ['crate', 3, 7], ['barrel', 12, 7], ['table', 3, 3], ['stool', 4, 3]]),
  'basement': ('Crafting Guild', 'crafting', [], [['workbench', 5, 5], ['workbench', 11, 5]], [['table', 3, 9], ['table', 12, 9], ['stool', 2, 9], ['stool', 4, 9], ['stool', 11, 9], ['stool', 13, 9], ['sack', 1, 6], ['sack', 14, 6], ['crate', 3, 7], ['barrel', 12, 7], ['plant', 3, 3], ['plant', 12, 3]])},
 'adventurers': {
  'ground': ("Adventurers' Hall", 'adventurer', [['guildmaster', 8, 5]], [], [['board', 4, 2], ['table', 3, 9], ['table', 12, 9], ['stool', 2, 9], ['stool', 4, 9], ['stool', 11, 9], ['stool', 13, 9], ['rack', 1, 6, 'e'], ['rack', 14, 6, 'w'], ['crate', 3, 7], ['barrel', 12, 7]]),
  'up': ("Slayers' Lounge", 'slayer', [['slayer', 8, 5]], [], [['rack', 1, 6, 'e'], ['rack', 14, 6, 'w'], ['rack', 1, 8, 'e'], ['rack', 14, 8, 'w'], ['table', 3, 9], ['table', 12, 9], ['stool', 2, 9], ['stool', 4, 9], ['stool', 11, 9], ['stool', 13, 9], ['barrel', 3, 7], ['crate', 12, 7]]),
  'basement': ('Hall of Capes', 'cape', [['capemaster', 6, 5], ['stylist', 10, 5]], [], [['statue', 3, 5], ['statue', 12, 5], ['plant', 2, 9], ['plant', 13, 9], ['plant', 4, 9], ['plant', 11, 9], ['table', 3, 8], ['table', 12, 8], ['crate', 1, 6], ['barrel', 14, 6]])},
}
COMMON = [['brazier', 3, 1], ['brazier', 12, 1], ['statue', 6, 1], ['statue', 10, 1], ['plant', 1, 1], ['plant', 14, 1], ['plant', 1, 10], ['plant', 14, 10],
          ['bookshelf', 1, 3, 'e'], ['bookshelf', 1, 4, 'e'], ['bookshelf', 14, 4, 'w'], ['bookshelf', 14, 5, 'w'], ['bookshelf', 1, 8, 'e'], ['bookshelf', 14, 8, 'w']]
for b in old['buildings']:
    nb = {k: b[k] for k in ('id', 'name', 'house', 'door')}; nb['floors'] = {}
    for fl, (name, icon, npcs, stations, extra) in FLOORS[b['id']].items():
        taken = {(x, y) for _, x, y, *r in extra} | {(n[1], n[2]) for n in npcs} | {(s[1], s[2]) for s in stations}
        decor = [d for d in extra]
        for d in COMMON:
            if (d[1], d[2]) not in taken and not (d[0] == 'statue' and b['id'] == 'adventurers' and fl == 'ground') and not (d[0] == 'bookshelf' and (d[1], d[2]) in taken): decor.append(d); taken.add((d[1], d[2]))
        if b['id'] == 'adventurers' and fl == 'ground': decor = [d for d in decor if not (d[0] == 'statue')]
        nb['floors'][fl] = {'name': name, 'icon': icon, 'npcs': npcs, 'stations': stations, 'decor': decor, 'rugs': RUG}
    G['buildings'].append(nb)
json.dump(G, open('06-Game_Data/guilds.json', 'w'), indent=1)
R = G['region']; ROW = {'up': 0, 'ground': 1, 'basement': 2}; pos = {}
for bi, b in enumerate(G['buildings']):
    for fl, f in b['floors'].items():
        for nid, lx, ly in f['npcs']: pos[nid] = (R['x0'] + bi * R['colStep'] + lx, R['y0'] + ROW[fl] * R['rowStep'] + ly)
c = json.load(open('06-Game_Data/config.json'))
for n in c['npcs']:
    if n['id'] in pos: n['x'], n['y'] = pos[n['id']]
json.dump(c, open('06-Game_Data/config.json', 'w'), indent=1)
print(len(pos), 'npcs moved;', sum(len(f['decor']) for b in G['buildings'] for f in b['floors'].values()) // 12, 'decor per floor on average')
