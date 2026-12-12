# Beast monsters (rebuilt 2026-12-07 on shared animal bases, lane fg-beast-pilots)

49 monsters: every id `shared/monster_split.json` gives lane `beast`. One `.glb` per id, listed in `manifest_beast.json`
(id -> file, name, archetype, gait, **scale**, sizeTiles, bounds, tris, clips with durations, materials, bones, bytes,
validity, hitTime). The humanoid-lane monsters are in their own manifest (`manifest_humanoid.json`, `README_humanoid.md`);
their `.glb` files in this folder are theirs.

## What is in each file
- One skinned mesh + one armature, **authored at about 1 tile**. Y up, faces +Z, origin on the ground under the body,
  1 unit = 1 tile. The in-game size is the manifest entry's `scale` (his SPEC scale from `monster_models.js`, or 1.0
  for the 7 hand-built `art.js` ones), which `gltf_art.js` `rigMonster` multiplies in. The files and the manifest must
  therefore always change together. (Until 2026-12-07 the scale was baked into the mesh and entries had no `scale`.)
- 1520-2980 triangles (budget 3000). Each family shares one base: a skinned hull grown from a named node graph
  (Skin + Subdivision, applied, one connected shell), plus seated parts (spikes, leaves, ears, eyes, claws, horns,
  wings, petals, flames, orbs), each rigid to one bone except bat membranes, which blend over the wing bones.
- Clips (30 fps, in place, bone TRS only): `idle` 2.0 s loop, `walk` 0.8 s loop, `attack` 0.6 s with the hit at
  0.38 s (frame 11.4), `hurt` 0.4 s, `death` 1.2 s ending in a held pose. Fliers hover; their death lands on the floor.
- Materials: flat MeshStandardMaterial per colour ROLE, roughness 1, metalness 0, named by role so his code can
  recolour by name: `fur` (body), `fur_dark` (body darkened), `accent` (his accent colour), `eyes` (emissive, his eye
  colour), plus `bone`, `glow`, `crystal`, `moss`, `mouth`, `leather`, `cloth` and similar where the parts need them.
  Faces are MEAN (friend's direction): slanted almond eyes with brows angled down inward, fangs where the animal has them.

## Identity
Every creature keeps his name, colours (his SPEC row exactly; the 7 hand-built ones take `art.js` makeMonster colours)
and his extra parts list: every extra appears and none is invented over it. Silhouettes come from each base's
proportion parameters, so a rat reads long and low, a boar as a barrel on short legs, a hound deep-chested and leggy.

## Bases (shared rigs and shared clips)
| base | ids |
|---|---|
| quadruped | thorn_wolf, tunnel_rat, thornhide_boar, cellar_gnawer, ink_stalker, pit_howler, pale_stalker, crystal_stalker, blight_hound, thunder_hound, bog_stalker, bone_howler, abyss_hunter, eclipse_beast, reed_hopper, burrow_hare |
| arthropod | crypt_spider, marsh_skitter, pond_strider, dusk_moth, stone_beetle, tomb_scarab, web_lurker, mire_moth, storm_moth, rime_crawler, venom_weaver, void_weaver |
| winged | gloom_bat, cave_howler, cinder_drake, storm_harpy |
| serpent | sand_creeper, obsidian_wyrm, swamp_wyrm, dune_wyrm, crystal_wyrm, abyss_serpent, mud_crawler, mire_leech |
| swarm | grub_swarm |
| blob / chest / wisp / floater / plant | cave_slime / hollow_mimic, lava_mimic / smoke_wisp, fog_specter, void_wisp / void_stalker / root_creeper |

Bone names belong to each base (the client plays clips by name, not by bone).

## Checks done (all 49, and the 9 beast skill pets in out/pets on the same bases)
- `gltf_validate` 0 errors on every file.
- Ground: lowest point 0 mm on every frame of every clip for walkers. Fliers hover and their death lands at 0 mm
  (measured skipping unweighted vertices, which the export drops anyway).
- Clip self-clipping in the game's own motion: every bone pair checked both ways; motion beyond the rest pose is under
  15 mm, or is named in the lane report.
- Loaded in his three r187 through `gltf_art.js` makeMonster from `out/` itself: every file from `.glb`, none failed,
  bones and the five clips at the durations above.
- Contact sheet of the whole roster: `lanes/fg-beast-pilots/sheets/roster_contact.png`; per-batch sheets in the same folder.

## Rebuilding
`python lanes/fg-beast-pilots/make.py <id>` builds one creature through typed MifBlender ops on the lane's own
headless Blender (`serve.py`); `plan.py` restages the manifests and `install.py` copies them here (backing up what it
replaces). Recipe: `lanes/fg-beast-pilots/RECIPE.md`. Bases: `base_quad.py`, `base_arach.py`, `base_wing.py`,
`base_serpent.py`, `base_swarm.py`, `base_other.py`; one module per creature.
