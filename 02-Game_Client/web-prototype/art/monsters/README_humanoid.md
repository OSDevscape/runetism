# Humanoid monsters (rebuilt 2026-12-07 on the hero body and rig)

51 monsters: every id `shared/monster_split.json` gives lane `humanoid`. One `.glb` per id, listed in
`manifest_humanoid.json` (id -> file, status, **scale**, colours, emissive, clips, heightTiles, tris). The beast-lane
monsters are in `manifest_beast.json` / `README_beast.md`.

## What is in each file
- One armature with the shared hero skeleton (bone names from `shared/skeleton.json`), so worn gear, attach bones and
  clips line up with the hero. Meshes are skinned to it; golems are rigid stone blocks, each weighted to one bone.
- **Authored at hero size** (the hero is ~1.68 units to the head): Y up, faces +Z, feet on y = 0, 1 unit = 1 tile.
  The in-game size is the entry's `scale` (his SPEC scale from `monster_models.js`, 1.0 for the hand-built `art.js`
  ones), which `gltf_art.js` `rigMonster` multiplies in. `heightTiles` is the authored height before that scale.
- Clips at 30 fps, in place: `idle` loop, `walk` and `run` loops, `attack` 0.6 s with the hit at frame 11 (0.38 s),
  `hurt` 0.4 s (a flinch that starts and ends on idle frame 0, so a hunched or crouched body keeps its posture),
  `death` ending in a held pose. Robed spirits hover; their hems never touch the floor.
- Materials: flat MeshStandardMaterial per colour ROLE (roughness 1, metalness 0), named by role so his code
  recolours by name. Emissive roles (`glow`, `eyes`, `gem`) carry the entry's `emissive` colour and strength.
- 1860-5700 triangles. Small and mid monsters stay under 3000-5000; the bulky ones (briar_ghoul, the big knights,
  the boss) stay under the 7000 big-monster budget.

## Identity
Each monster keeps his name, his SPEC colours and his extra-parts list: every extra appears, and none is invented
over it. Body plans:
- **armoured / clothed**: the hero body with worn pieces and a held weapon or shield.
- **robed spirit**: a full robe skinned to the legs, hovering.
- **imp, demon, brute, troll**: a bare, reshaped body with its own horns, tails, tusks, spines or wings.
- **undead**: a skull head with a 3D ribcage.
- **golem**: rigid stone, iron or bone blocks with joint stones, a chest yoke and a small sunk head.

## Verified
- All 51 load in three r187 through `makeMonster` and play every clip.
- glTF validation: 0 errors, 0 warnings.
- Clip crossing audit: no limb passes through the body past 30 mm, except held weapon grips inside their own fist.
  Golems were checked by true depth, because a rigid block's edge metric overstates shallow crossings.
- Ground contact: the lowest point stays within a few centimetres of y = 0. The deepest are the death falls, golems
  at -24 to -46 mm mid-fall.
