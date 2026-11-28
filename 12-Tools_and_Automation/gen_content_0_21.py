#!/usr/bin/env python3
"""Runetism 0.21: skill capes (level 99), maxed cape, skilling pets, Quill the Cape Keeper. Runs 0.20 (and so 0.19) first. Idempotent."""
import json, os, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); D = os.path.join(ROOT, '06-Game_Data')
subprocess.check_call([sys.executable, os.path.join(ROOT, '12-Tools_and_Automation', 'gen_content_0_20.py')])
load = lambda f: json.load(open(os.path.join(D, f)))
def save(f, d): json.dump(d, open(os.path.join(D, f), 'w'), indent=1, ensure_ascii=False); open(os.path.join(D, f), 'a').write('\n')
items = load('items.json'); skills = load('skills.json'); cfg = load('config.json'); guides = load('guides.json')
items = [i for i in items if not (i['id'].endswith('_cape') and i.get('cape') or i['id'] == 'maxed_cape')]
STATS = dict(blade=dict(atk=8, str=4), might=dict(str=8), guard={'def': 12}, ranged=dict(ratk=8, rstr=3), magic=dict(matk=12), vigor={'def': 6}, prayer={'def': 6})
for s in skills:
    k = s['id']; st = dict(atk=0, str=0, **{'def': 4}); st.update(STATS.get(k, {}))
    items.append(dict(id=f'{k}_cape', name=f"{s['name']} cape", value=25000, slot='back', reqSkill=k, reqLevel=99, **st, cape=True, examine=f"Only for a level 99 {s['name']} master."))
items.append(dict(id='maxed_cape', name='Maxed cape', value=100000, slot='back', atk=6, str=6, **{'def': 12}, ratk=6, rstr=3, matk=10, capeAll=True, examine='Level 99 in every skill. Wow!'))
PETS = [('rocky', 'Rocky', 'mining'), ('beaver', 'Chip the Beaver', 'woodcutting'), ('heron', 'Wade the Heron', 'fishing'), ('chick', 'Toast the Chick', 'cooking'), ('ember_sprite', 'Cinder Sprite', 'firemaking'),
        ('sprout', 'Sprout', 'farming'), ('anvil_imp', 'Clink the Imp', 'smithing'), ('owlet', 'Fletch the Owlet', 'fletching'), ('stitch', 'Stitch', 'crafting'), ('rune_wisp', 'Rune Wisp', 'runecrafting'),
        ('halo', 'Halo', 'prayer'), ('skullbat', 'Boney the Bat', 'slayer')]
cfg['pets'] = dict(xpPerChance=45000, defs=[dict(id=i, name=n, skill=s) for i, n, s in PETS])
npcs = [n for n in cfg['npcs'] if n['id'] != 'capemaster']
caps = [f"{s['id']}_cape" for s in skills] + ['maxed_cape']
npcs.append(dict(id='capemaster', name='Quill the Cape Keeper', role='supply', race='human', x=26, y=24, look=dict(skin=15780000, hair=14211288, shirt=8132672, pants=3355494, hat=14729818, beard=14211288, scale=1.0),
  greeting='Hello! I am Quill. I sell skill capes. You need level 99.', sells=caps, buys=caps, stores=[], storesTools=[]))
cfg['npcs'] = npcs
guides['capemaster'] = dict(intro='Hello! I am Quill. I can teach you 2 things. Pick one!', chapters=[
  dict(id='capes', title='Skill capes', icon='mining_cape', pages=['A cape shows you are a master! [mining_cape]', 'Reach level 99 in a skill. Then buy its cape from me.', 'Each cape costs 25000 Gold. Save up!', 'Capes also give a small boost.', 'Level 99 in every skill? Buy the Maxed cape! [maxed_cape]']),
  dict(id='pets', title='Pets', icon='maxed_cape', pages=['Pets are tiny friends. They follow you!', 'Train a skill. You may find its pet. It is rare!', 'Open the Skills tab. Pick a pet to call it.', 'Mining, fishing, cooking and more have a pet.', 'Gather your whole pet team!'])])
save('items.json', items); save('config.json', cfg); save('guides.json', guides)
print('capes', len(caps), 'pets', len(PETS))
