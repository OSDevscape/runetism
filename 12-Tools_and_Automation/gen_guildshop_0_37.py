"""0.37: build the Adventurers' Guild shop (paid in Marks) as a mirrored, recolored and reflavored copy of the Slayer shop."""
import json, copy
D = '06-Game_Data/'
S = json.load(open(D + 'slayer_shop.json'))
G = {'slots': S['slots']}
G['rations'] = dict(S['rations'], costs=[c * 10 for c in S['rations']['costs']])
G['rewards'] = [dict(id='guild_ration', marks=100, qty=1), dict(id='guild_ration', marks=450, qty=5)]
U = copy.deepcopy(S['upgrades'])
colors = {'common': '#d6d6d6', 'uncommon': '#5fd4c8', 'rare': '#5fa8ff', 'epic': '#b58cff', 'legendary': '#ffd24d'}
for r in U['rarities']: r['color'] = colors[r['id']]
U['rollCost'] = {k: v * 10 for k, v in U['rollCost'].items()}
BUF = ['Honed', 'Sure Aim', 'Quilted', 'Tough', 'Fat Purse', 'Quick Wit', 'Razor Edge', 'Hawk Eye', 'Sturdy', 'Rested', 'Light Foot', 'Fang', 'Feast', 'Mentor', 'Hardy', 'Cleaver', 'Bulwark', 'Bold Heart', 'Swift Hand', 'Famous']
DEB = ['Notched', 'Wobbly', 'Thin Coat', 'Weak', 'Holey Purse', 'Dim Wit', 'Chipped', 'Hazy', 'Worn Coat', 'Slow Mend', 'Tired Feet', 'Bite Back', 'Picky', 'Dunce Cap', 'Brittle', 'Butterfin', 'Glass Coat', 'Timid', 'Heavy Hand', 'Unknown']
DEB[15] = 'Fumbler'; DEB[19] = 'Forgotten'
def remap(lst, names, tag):
    out = []
    for m, n in zip(lst, names):
        m = dict(m); m['id'] = 'g_' + m['id']; m['name'] = n
        fx = m['fx']
        if 'sxp' in fx: fx = {'marks': fx['sxp']}; m['desc'] = ('+' if fx['marks'] > 0 else '') + f"{fx['marks']}% Marks from jobs"
        elif 'points' in fx: fx = {'fame': fx['points']}; m['desc'] = ('+' if fx['fame'] > 0 else '') + f"{fx['fame']}% Fame from jobs"
        m['fx'] = fx; out.append(m)
    return out
U['buffs'] = remap(U['buffs'], BUF, 'b'); U['debuffs'] = remap(U['debuffs'], DEB, 'd')
G['upgrades'] = U
NAMES = {'heavy_hands': 'Strong Arm', 'tough_skin': 'Iron Skin', 'sharp_eyes': 'Eagle Sight', 'quick_spawn': 'Swift Spawn', 'gold_rush': 'Gold Rush', 'quick_study': 'Quick Study', 'mender': 'Mender', 'treasure_hunter': 'Double Loot'}
boons = []
for b in S['boons']['list']:
    b = copy.deepcopy(b); b['id'] = 'c_' + b['id']; b['name'] = NAMES[b['id'][2:]]; b['cost'] *= 10
    b['desc'] = b['desc'].replace('your job monsters', 'all monsters').replace('Your job monsters', 'All monsters').replace('your job', 'today').replace(' from all monsters', ' from kills')
    b['desc'] = b['desc'].replace('and Slayer XP', '').replace('  ', ' ')
    b['fx'].pop('sxp', None); boons.append(b)
G['boons'] = dict(maxActive=3, list=boons)
G['unlocks'] = dict(maxTier=4, extraPerTier=0.25, rewardShare=0.5, base=dict(daily=100, weekly=300, monthly=900), costMult=S['unlocks']['costMult'])
json.dump(G, open(D + 'guild_shop.json', 'w'), indent=1, ensure_ascii=False)
print('guild_shop.json', len(U['buffs']), len(U['debuffs']), len(boons))
