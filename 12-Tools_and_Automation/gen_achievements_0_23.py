#!/usr/bin/env python3
"""Runetism 0.23: adds ~170 achievements to 06-Game_Data/achievements.json. Idempotent (marker file lists generated ids)."""
import json, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); D = os.path.join(ROOT, '06-Game_Data')
L = lambda f: json.load(open(os.path.join(D, f)))
ach = L('achievements.json'); skills = L('skills.json'); mons = L('monsters.json'); regs = L('regions.json')['regions']; items = L('items.json')
mk = os.path.join(D, '_generated_ach.json')
if os.path.exists(mk): old = set(json.load(open(mk))); ach = [a for a in ach if a['id'] not in old]
have = {a['id'] for a in ach}; made = []
def add(i, n, d, **check):
    assert i not in have, i; have.add(i); made.append(i); ach.append(dict(id=i, name=n, desc=d, check=check))
TIER = {30: 'Apprentice', 50: 'Adept', 70: 'Expert', 90: 'Master', 99: 'Legend'}
for s in skills:
    for lv, t in TIER.items(): add(f"{s['id']}_{lv}", f"{s['name']} {t}", f"Reach {s['name']} level {lv}.", skill=s['id'], level=lv)
for lv, n in [(50, 'Rising Star'), (75, 'Top Talent'), (99, 'Master of One')]: add(f'any_{lv}', n, f'Reach level {lv} in any skill.', skill='any', level=lv)
for t, n in [(250, 'Getting Started'), (600, 'Dedicated'), (900, 'Seasoned'), (1200, 'Veteran'), (1500, 'Elite'), (1782, 'Maxed Out')]: add(f'total_{t}', n, f'Reach total level {t}.', total=t)
for c, n in [(40, 'Brawler'), (70, 'Champion'), (90, 'Warlord'), (99, 'Conqueror')]: add(f'combat_{c}', n, f'Reach combat level {c}.', combat=c)
for k, n in [(5, 'Jack of Trades'), (10, 'Skilled Hands')]: add(f'at50_{k}', n, f'Get {k} skills to level 50.', skillsAt=50, count=k)
for k, n in [(10, 'Highly Skilled'), (18, 'Master of All')]: add(f'at99_{k}', n, f'Get {k} skills to level 99.', skillsAt=99, count=k)
add('at70_all', 'Well Trained', 'Get every skill to level 70.', skillsAt=70, count=len(skills))
for t, n in [(10, 'Task Taker'), (50, 'Slayer Pro'), (100, 'Slayer Legend'), (250, 'Slayer Master')]: add(f'tasks_{t}', n, f'Finish {t} Slayer tasks.', tasks=t)
for t, n in [(5, 'On a Roll'), (15, 'Unstoppable')]: add(f'streak_{t}', n, f'Finish {t} Slayer tasks in a row.', streak=t)
for m in mons:
    kc = 25 if m['level'] < 40 else 15 if m['level'] < 70 else 5 if m['level'] < 92 else 1
    add(f"kc_{m['id']}", f"{m['name']} Hunter", f"Defeat {kc} {m['name']}." if kc > 1 else f"Defeat the {m['name']}.", monster=m['id'], kc=kc)
for k, n in [(100, 'Monster Masher'), (500, 'Monster Hunter'), (2000, 'Monster Slayer'), (10000, 'Monster Legend')]: add(f'kills_{k}', n, f'Defeat {k:,} monsters in total.', kills=k)
add('kinds_10', 'Monster Spotter', 'Defeat 10 kinds of monster.', kinds=10); add('kinds_25', 'Monster Expert', 'Defeat 25 kinds of monster.', kinds=25); add('kinds_all', 'Monster Scholar', 'Defeat every kind of monster.', kinds=len(mons))
for k, n in [(25, 'Bone Burier'), (250, 'Bone Collector'), (2500, 'Bone Baron'), (10000, 'Bone Legend')]: add(f'bones_{k}', n, f'Bury {k:,} bones.', bones=k)
for k, n in [(1, 'Pet Owner'), (4, 'Pet Collector'), (8, 'Pet Lover'), (12, 'Pet Master')]: add(f'pets_{k}', n, f'Find {k} skilling pet{"s" if k > 1 else ""}.', pets=k)
for r in regs: add(f"visit_{r['id']}", f"Visit {r['name']}", f"Travel to {r['name']}.", visit=r['name'])
add('regions_5', 'Explorer', 'Visit 5 faraway regions.', regions=5); add('regions_all', 'World Traveller', 'Visit every faraway region.', regions=len(regs))
add('cape_any', 'Cape Wearer', 'Wear a skill cape.', cape=True); add('cape_max', 'Maxed Cape', 'Wear the Maxed cape.', maxedCape=True)
for a in ach: pass
json.dump(ach, open(os.path.join(D, 'achievements.json'), 'w'), indent=1, ensure_ascii=False); open(os.path.join(D, 'achievements.json'), 'a').write('\n')
json.dump(made, open(mk, 'w')); print(len(made), 'added;', len(ach), 'total')
