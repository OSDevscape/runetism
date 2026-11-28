#!/usr/bin/env python3
"""Runetism 0.30 - writes 06-Game_Data/lore_npcs.json (long NPC backgrounds, secrets, relationships and quest hooks for the Wiki).
The lore text lives in lore_src/ next to this file. NOT loaded by the game server; only used by the website build."""
import json, os, runpy
here = os.path.dirname(os.path.abspath(__file__)); ns = {}
for p in ('part1.py', 'part2.py', 'part3.py', 'part4.py'):
    exec(open(os.path.join(here, 'lore_src', p)).read(), ns)
out = {'order': ns['LORE_ORDER'] + (['guildmaster'] if 'guildmaster' not in ns['LORE_ORDER'] else []), 'npcs': ns['LORE']}
json.dump(out, open(os.path.join(here, '..', '06-Game_Data', 'lore_npcs.json'), 'w'), indent=1, ensure_ascii=False); print('wrote lore_npcs.json', len(out['npcs']), 'npcs')
