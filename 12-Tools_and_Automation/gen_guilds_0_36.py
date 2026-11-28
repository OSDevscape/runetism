"""Writes 06-Game_Data/guilds.json and moves the town NPCs onto their guild floors in config.json (v0.36.0). Run from the repo root."""
import json
G = {
 "region": {"x0": 320, "y0": 40, "colStep": 26, "rowStep": 22, "w": 23, "h": 17},
 "stairs": {"up": [4, 2], "down": [18, 2], "door": [11, 15], "banner": [11, 1], "arrive": 1},
 "buildings": [
  {"id": "gatherers", "name": "Gatherers' Guild", "house": [22, 26, 25, 29], "door": {"face": "e", "y": 27}, "floors": {
    "ground": {"name": "Woodcutting Guild", "icon": "woodcutting", "npcs": [["woodcutter", 11, 6]], "stations": [], "decor": [["crate", 4, 9], ["barrel", 18, 9], ["crate", 4, 13], ["barrel", 18, 13]]},
    "up": {"name": "Mining Guild", "icon": "mining", "npcs": [["miner", 11, 6]], "stations": [], "decor": [["crate", 4, 9], ["barrel", 18, 9], ["crate", 18, 13]]},
    "basement": {"name": "Fishing Guild", "icon": "fishing", "npcs": [["fisher", 11, 6]], "stations": [], "decor": [["barrel", 4, 9], ["crate", 18, 9], ["barrel", 4, 13]]}}},
  {"id": "makers", "name": "Makers' Guild", "house": [39, 26, 42, 29], "door": {"face": "w", "y": 27}, "floors": {
    "ground": {"name": "Smithing Guild", "icon": "smithing", "npcs": [], "stations": [["furnace", 8, 7], ["anvil", 14, 7]], "decor": [["barrel", 4, 9], ["crate", 18, 9], ["barrel", 18, 13]]},
    "up": {"name": "Cooking Guild", "icon": "cooking", "npcs": [], "stations": [["range", 8, 7], ["range", 14, 7]], "decor": [["barrel", 4, 9], ["crate", 18, 9], ["crate", 4, 13]]},
    "basement": {"name": "Firemaking Guild", "icon": "firemaking", "npcs": [], "stations": [], "decor": [["brazier", 8, 7], ["brazier", 14, 7], ["crate", 4, 9], ["barrel", 18, 9]]}}},
  {"id": "growers", "name": "Growers' Guild", "house": [22, 36, 25, 39], "door": {"face": "e", "y": 37}, "floors": {
    "ground": {"name": "Farming Guild", "icon": "farming", "npcs": [["farmer", 11, 6]], "stations": [], "decor": [["crate", 4, 9], ["barrel", 18, 9], ["crate", 4, 13], ["barrel", 18, 13]]},
    "up": {"name": "Fletching Guild", "icon": "fletching", "npcs": [], "stations": [["workbench", 8, 7], ["workbench", 14, 7]], "decor": [["barrel", 4, 9], ["crate", 18, 9]]},
    "basement": {"name": "Crafting Guild", "icon": "crafting", "npcs": [], "stations": [["workbench", 8, 7], ["workbench", 14, 7]], "decor": [["crate", 4, 9], ["barrel", 18, 9]]}}},
  {"id": "adventurers", "name": "Adventurers' Guild", "house": [39, 36, 42, 39], "door": {"face": "w", "y": 37}, "floors": {
    "ground": {"name": "Adventurers' Hall", "icon": "adventurer", "npcs": [["guildmaster", 11, 6]], "stations": [], "decor": [["board", 6, 5], ["crate", 18, 9], ["barrel", 4, 13]]},
    "up": {"name": "Slayers' Lounge", "icon": "slayer", "npcs": [["slayer", 11, 6]], "stations": [], "decor": [["barrel", 4, 9], ["crate", 18, 9]]},
    "basement": {"name": "Hall of Capes", "icon": "cape", "npcs": [["capemaster", 7, 6], ["stylist", 15, 6]], "stations": [], "decor": [["crate", 4, 11], ["barrel", 18, 11]]}}}]
}
G['keepClear'] = [[134, 118], [111, 137], [147, 119], [114, 119], [138, 147], [132, 126], [122, 120]]  # old helper tiles stay clear of trees and rocks
json.dump(G, open('06-Game_Data/guilds.json', 'w'), indent=1)
R = G['region']; ROW = {'up': 0, 'ground': 1, 'basement': 2}
pos = {}
for bi, b in enumerate(G['buildings']):
    for fl, f in b['floors'].items():
        for nid, lx, ly in f['npcs']: pos[nid] = (R['x0'] + bi * R['colStep'] + lx, R['y0'] + ROW[fl] * R['rowStep'] + ly)
c = json.load(open('06-Game_Data/config.json'))
for n in c['npcs']:
    if n['id'] in pos: n['x'], n['y'] = pos[n['id']]
if not any(n['id'] == 'guildmaster' for n in c['npcs']):
    c['npcs'].append({"id": "guildmaster", "name": "Bram the Guildmaster", "role": "guild", "race": "human", "x": pos['guildmaster'][0], "y": pos['guildmaster'][1],
      "look": {"skin": 14595210, "hair": 9136404, "shirt": 3113936, "pants": 3355494, "hat": 12154120, "beard": 9136404, "scale": 1.08},
      "greeting": "Hello, adventurer! I post jobs on the board. Do them to earn Marks and fame."})
json.dump(c, open('06-Game_Data/config.json', 'w'), indent=1)
print(pos)
