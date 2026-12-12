# Hero (lane friend-hero)

| file | what it is |
|---|---|
| `hero.glb` | the player character: skeleton v3, 13 body meshes (one per hide group), 10 hair styles, 11 clips, smooth shading, custom normals |
| `hide_groups.json` | hide group -> mesh node; the worn manifest's `covers` names these groups |

## Rest pose is not the bind pose (on purpose)
In the bind pose the fists touch the thighs, so any glove or gauntlet sank into any leg piece. `hero.glb` carries a rest
pose in its node transforms only (geometry and inverse bind matrices unchanged): both upper arms turned 0.14 rad out
from the body, `attach_offhand` moved 5 cm out and 12 cm forward (the shield clears the thigh), `attach_back` moved 6 cm
back (the quiver sits on the armour, not in it). Worn pieces bind to these bones BY NAME with their own inverse binds
(the adapter's makeHero), so they follow with no refit.

Re-export rule: after exporting from `hero_rig.blend`, apply the same transforms again:
`python work/glb_rest_pose.py <exported>.glb out/hero/hero.glb work/rest_pose_ops.json`.

## Checked
- `gltf_validate`: 0 errors, 0 warnings.
- Clip audit in his three r187 (`work/clipaudit.html`): his animateEnt limb swings (thighs +-0.75 rad, arms +-0.55,
  right arm -1.75 on a hit, -1.0 fishing), every worn family and mixes, every held shape in its hand, the adapter's
  slot rules. Hits at 5 mm or more: 1403 -> 684 from the hero side; shield, glove, hand and quiver vs body: 0;
  held items vs body and gear: 275 -> 0. What is left is gear fit (the worn lane's).

## Patched after export (12-07)
hero.glb is patched in place by `work/hero_fix.py` (positions and weights, same counts): eyes 46 x 38 mm, thigh tops 32 mm inside (16 left a thin inner-crotch sliver at run swing) the hip shell with the hip shell weighted onto the thigh bones, hair fringes lifted off the eyes. hero_rig.blend does NOT carry this: a re-export from it must be followed by `python work/hero_fix.py <in> <out>`. Measures: `work/eye_vis.py`, `work/poke.py`. Clip audit before/after: 573 hits >=5 mm both, none new; the 32 mm step on the same day's gear: 21 vs 21, none new.

## Hair styles
One node per style, `hair_<NN>_<name>`, NN = the index in his appearance.json `hairStyles`: hair_00_short, hair_01_buzz_cut,
hair_02_long, hair_03_ponytail, hair_04_spiky, hair_05_bun, hair_06_mohawk, hair_08_pigtails, hair_09_curly, hair_10_bob.
Style 7 (Bald) has no node. The adapter shows the player's style and hides every style under a head item. Each is <= 600
triangles except the three hanging styles below (720 to 1224); hanging hair (long, ponytail, bob, pigtails) is weighted
head -> neck -> chest down its length, so it follows the body.
Hair is flat-shaded (one colour per face, material `hair`, recoloured from his look).
hair_00_short is final: one closed mesh, 280 triangles, its source mesh in `hair/hair_00_short.json` (vertices, faces,
vertex groups). It is weighted to `head`, except the back's V, which blends to 0.5 head / 0.5 neck at its tip so it stays
outside body collars when the head tilts (mine, death). Checked with every body, cape, glove and amulet worn bare-headed
in all 11 clips: no hit in idle or walk.
hair_02_long, hair_03_ponytail and hair_08_pigtails are final: each is one closed mesh that keeps the earlier shape and
stands out only where it meets worn gear, with its source mesh in `hair/` (vertices, faces, vertex groups).
- hair_02_long (720 triangles): the back lies over capes down to the shoulder blades and ends just above the quiver.
- hair_03_ponytail (1224 triangles) and hair_08_pigtails (1150 triangles): the cap with its front fringe spikes, joined to
  the tail or tails.
Checked with every body, cape, glove and amulet worn bare-headed in all 11 clips: no hit in idle or walk; the ponytail has
none in any clip. Pose items fixed in the clips (bow, death, cook, mine; meshes, hair and weights untouched): hair-vs-gear poses on the
long hair 31 -> 11, amulet in cook and mine 72 mm -> 0 and 8 mm, the death roll against tall plate collars 44 mm -> 0, the bow
draw hand off the face 34 mm -> 0, pigtails bow@11.4 60 mm -> 0. Still open, named: pigtails bow@12 (one frame after
release) 42 mm into the cinder plate collar, long hair bow@11.4 15 mm into the cinder plate, and the amulet 8 mm into
the long hair in the lying death frames.

## Clips
30 fps, in place (no root motion), named idle, walk, run, attack, chop, mine, bow, cast, fish, cook, death.
Swings (attack, chop, mine, bow, cast) are 0.6 s with the hit or release at 0.38 s; walk loops in 1.0 s, run 0.6 s,
idle and fish 2.0 s, cook 1.2 s; death is 1.2 s and ends lying on the back. Every key carries the rest pose above (upper
arms 0.14 rad out); attach bones are never animated (`static_nodes` in the rest-pose ops), so held items and the quiver
keep their rest offsets while a clip plays. His game still drives the hero with animateEnt limb swings; the clips are
there for anything that wants them.
