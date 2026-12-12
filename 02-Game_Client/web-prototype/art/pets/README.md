# Pets (lane fg-monsters-beasts)

All 42 pets from his `06-Game_Data/config.json` `pets`: the 12 skill pets (`defs`: rocky, beaver, heron, chick,
ember_sprite, sprout, anvil_imp, owlet, stitch, rune_wisp, halo, skullbat) and the 30 monster pets (`monsterDefs`,
ids `mp_<monster>`). One `.glb` per pet id, listed in `manifest.json` (id -> file, name, monster or skill, archetype,
sizeTiles, bounds, tris, clips, materials).

## Changed 2026-12-07: beast skill pets rebuilt, beast monster pets removed (lane fg-beast-pilots)
- The 9 beast skill pets (beaver, stitch, chick, owlet, heron, skullbat, ember_sprite, rune_wisp, sprout) are rebuilt on
  the beast monsters' bases (see `../monsters/README_beast.md`). His `makePet(id)` is `makeMonster('pet_' + id)`, so they
  are monsters: authored at about 1 tile, sized by the entry's `scale` = his `pet_*` SPEC scale (0.55-0.8), which
  `gltf_art.js` makePet applies through rigMonster. They carry the five monster clips (idle, walk, attack, hurt,
  death), not `happy`; nothing in the client plays `happy`. Faces are mean like the monsters. 1520-2956 triangles.
  beaver is a four-legged beaver again (buck teeth for his 'tusks', a flat paddle for his 'clubtail'); chick, owlet and
  heron fly.
- The 19 monster pets of beast monsters (mp_abyss_serpent ... mp_void_wisp) are no longer listed: with no pets entry,
  `gltf_art.js` makePet falls back to his own rule, the monster's model at 0.32, so they show the rebuilt monsters.
  Their old files are kept in `lanes/fg-beast-pilots/removed_mp/`.
- The manifest now lists 23 pets: these 9, plus 14 that are unchanged (the 3 non-beast skill pets rocky, anvil_imp and
  halo, and the 11 humanoid-lane monster pets). The sections below were written for those 14 and the first pass.

## What they are
- Small, cute versions: big heads, short legs, bigger eyes, of the same archetype rigs the beast monsters use; the
  pets of humanoid-lane monsters (cinder_imp, mossback_troll, ember_knight, frost_banshee, obsidian_guard,
  magma_beast, bone_colossus, dread_knight, hollow_king, frost_troll, eclipse_seraph) are chibi bipeds of this lane
  (not the hero skeleton: pets wear nothing).
- Colours and extra parts are his (SPEC `pet_*` rows for skill pets; the monster's own row for monster pets).
- Size: each pet is scaled so its largest extent is ~0.42-0.62 tiles (monster pets grow a little with their
  monster's scale). His current code draws monster pets at 0.32 x the monster; these are sized for readability.
- 710-1152 triangles (STYLE cap 1500), sculpted like the monsters (second pass, 2026-12-06). Cute faces (friend's
  direction, 2026-12-06): big glossy eyes - iris in role `eyes` (dark irises lifted so they read on dark pets), dark
  `pupil`, white emissive `eye_hi` highlight - and a small `pupil`-coloured smile; spider pets use their widest eye pair
  and get a bigger head. `cave_slime` keeps its own diamond eyes. `beaver` now sits upright like its
  reference and uses the biped pet rig (bones root, body, head, arm_l/r, leg_l/r, tail_1, ear_l/r). Same material roles as the monsters (`skin` for chibi faces/bodies, `metal` for knights).
- Clips (30 fps, in place): `idle` 2.0 s loop, `walk` 0.8 s loop, `happy` 1.0 s loop (hops, tail wag, cheering arms,
  spins for floaters).

## Checks done (all 42)
- Loaded and played in his three r187 in the browser: 42/42 load, skinned, the three clips present with exact
  durations, each clip moves the bones, materials flat. Result: `lanes/fg-monsters-beasts/verify/sheet_pets_verify.json`.
- `gltf_validate` 0 errors on every file. Game-ready `mesh_quality`: only `uvMissing` (by contract) except the
  floaters/halos whose motes, orbs and halos float by his design (rune_wisp, halo, mp_void_wisp, mp_hollow_king,
  mp_eclipse_seraph). Rebuild 2026-12-06: 42/42 valid, viewer 42/42 ok (`lanes/fg-beasts-2/sheets/sheet_pets_final.png`).
- Contact sheet `contact_pets.png`; clip poses in `lanes/fg-monsters-beasts/sheets/poses_pets.png`.

Rebuild: `BEAST_OUT= python lanes/fg-beasts-2/run2.py pets` (the sculpted pass; `lanes/fg-monsters-beasts/run.py` is the first, boxy one).
