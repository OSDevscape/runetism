"""0.38: the Adventurers' Guild ranks. Rank = Fame level (1-50), five Progression Tiers of ten ranks. Writes 06-Game_Data/ranks.json."""
import json
T = [
 ('initiation', 'Initiation', 'The beginning. Every adventurer starts here. Insignia are plain silver, like enlisted chevrons.', [
  ('Recruit', 'Plain silver shield'), ('Initiate', 'One silver chevron'), ('Novice', 'Two silver chevrons'), ('Apprentice', 'Three silver chevrons'),
  ('Aspirant', 'Three chevrons with a lower bar'), ('Wayfarer', 'Three chevrons with one rocker'), ('Pathfinder', 'Three chevrons with crossed miniature trails'),
  ('Explorer', 'Three chevrons with a compass emblem'), ('Delver', 'Three chevrons with a silver gemstone'), ('Adventurer', 'Three chevrons, two rockers and a central star')]),
 ('recognition', 'Recognition', 'You start to earn a name. Insignia get fancier, with crossed weapons, stars and rockers.', [
  ('Journeyman', 'Silver chevrons with crossed swords'), ('Trailblazer', 'Silver chevrons with a winged emblem'), ('Scout', 'Silver chevrons with a crescent'),
  ('Outrider', 'Silver chevrons with two stars'), ('Veteran', 'Silver chevrons with a central shield'), ('Seasoned Veteran', 'Shield, crossed swords and rocker'),
  ('Renowned', 'Silver star surrounded by chevrons'), ('Champion', 'Silver star and laurel branches'), ('Hero', 'Silver star, crossed swords and wreath'),
  ('Paragon', 'Large silver star, ornate shield and full wreath')]),
 ('mastery', 'Mastery', 'An exceptional adventurer. Insignia turn to bars and oak leaves, like officer ranks.', [
  ('Adept', 'One bronze bar'), ('Proven', 'Two bronze bars'), ('Expert', 'Three bronze bars'), ('Elite', 'One silver bar with border'),
  ('Valiant', 'Two silver bars with border'), ('Exemplar', 'Silver bar with crossed swords'), ('Master Adventurer', 'Silver oak leaf'),
  ('Grand Adventurer', 'Gold oak leaf'), ('Ascendant', 'Gold oak leaf with star'), ('Transcendent', 'Gold oak leaf, crossed swords and three stars')]),
 ('ascendancy', 'Ascendancy', 'A figure of great renown. Eagles, stars and gold and silver heraldry.', [
  ('Knight', 'One silver star'), ('High Knight', 'Two silver stars'), ('Warden', 'Three silver stars'), ('Sentinel', 'Silver eagle'),
  ('Guardian', 'Silver eagle with star'), ('Luminary', 'Silver eagle with three stars'), ('Sovereign', 'Gold eagle with one star'),
  ('High Sovereign', 'Gold eagle with two stars'), ('Fabled', 'Gold eagle with three stars and wreath'), ('Legendary', 'Gold eagle with five stars and ornate shield')]),
 ('transcendence', 'Transcendence', 'The highest level of adventuring. Very rare. Crowns, sun and moon, golden eagles and gems.', [
  ('Mythic', 'Gold crown with one star'), ('Mythborn', 'Gold crown with two stars'), ('Celestial', 'Crown with celestial gemstone'), ('Astral', 'Crown with moon and sun'),
  ('Divine', 'Golden eagle with crown'), ('Exalted', 'Crowned eagle with laurel wreath'), ('Immortal', 'Crowned eagle with five stars'),
  ('Empyrean', 'Ornate crown, celestial wings and gemstones'), ('Worldshaper', 'Crowned golden eagle, runes and celestial wreath'),
  ('Eternal', 'Grand golden crown, eagle, five stars, full wreath and central gemstone')]),
]
TIER_FAME = [150, 500, 1200, 2500, 0]   # bonus Fame for finishing a tier
BADGE = {t[0]: 'badge_' + t[0] for t in T}
ranks = []
n = 0
for ti, (tid, tname, blurb, rs) in enumerate(T):
    for k, (title, design) in enumerate(rs):
        n += 1; rw = {'marks': 100 + 40 * n + (n // 10) * 200}
        if n % 5 == 0 and n % 10 != 0: rw['items'] = [{'id': 'guild_ration', 'qty': 5 + n // 5}]
        if k == 9:
            rw['items'] = [{'id': BADGE[tid], 'qty': 1}, {'id': 'guild_ration', 'qty': 10 + 5 * ti}]
            if TIER_FAME[ti]: rw['fame'] = TIER_FAME[ti]
            rw['marks'] += 500 * (ti + 1)
        ranks.append({'n': n, 'title': title, 'tier': tid, 'design': design, 'reward': rw})
tiers = [{'id': t[0], 'name': t[1], 'blurb': t[2], 'from': i * 10 + 1, 'to': i * 10 + 10, 'badge': BADGE[t[0]]} for i, t in enumerate(T)]
json.dump({'tiers': tiers, 'ranks': ranks}, open('06-Game_Data/ranks.json', 'w'), indent=1)
# the five tier badges (guild items)
it = json.load(open('06-Game_Data/items.json'))
it = [x for x in it if not x['id'].startswith('badge_')]
for i, t in enumerate(T):
    it.append({'id': BADGE[t[0]], 'name': t[1] + ' badge', 'value': 0, 'examine': f"Proof you finished the {t[1]} tier of the Adventurers' Guild."})
json.dump(it, open('06-Game_Data/items.json', 'w'), indent=1, ensure_ascii=False)
print(len(ranks), 'ranks')
