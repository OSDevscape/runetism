# World assets (smooth look, lane fg-world-smooth; designs measured by lane fg-npcs-world)

62 `.glb` files, one per id: all 42 resource nodes and 4 stations from `resources.json`, the 14 crops from
`crops.json` (`crop_<id>`), plus `fire` and `log_pile`. `manifest.json` maps id -> file and lists nodes, states,
clips, size, triangle counts and materials. `manifest.coverage` lists every node and station id, and the build
fails if any is missing.

## Conventions
- 1 unit = 1 tile, +Y up, front +Z. The origin is on the ground at the tile centre (for fishing spots, on the water
  surface; his code puts that group at y -0.2). Every asset fits one tile (`sizeTiles [1,1]`).
- Flat colours only: MeshStandardMaterial, roughness 1, metalness 0, one material per colour ROLE. Recolour by name.
  World roles: `stone`, `stone_dark`, `gravel`, `ore`, `gem`, `crack`, `glow`, `wood`, `wood_cut`, `wood_dark`,
  `leaf`, `leaf_2`, `leaf_3`, `sand`, `sand_dark`, `water`, `foam`, `fish`, `fish_belly`, `metal`, `metal_trim`,
  `leather`, `cloth`, `fire`, `fire_hot`, `fire_core`, `soil`, `soil_dark`, `crop`, `stalk`, `stalk_ripe`, `food`.
  Emissive roles carry `emissive` in the manifest.
- Colours come from his tables (art.js / content.js: ROCK base and fleck, NEW_ROCK, NEW_TREE, NEW_METAL, FISH_COL,
  the tool tint, NEW_CROP), so the files look like his current scene, only modelled.
- Smooth look (STYLE.md 2026-12-06): bodies are Catmull-Clark smoothed with creases kept by angle (saw cuts, stone
  planes and crystal facets stay crisp), then smooth-shaded by angle 40 deg. Decoration (ore veins, cracks, runes,
  bands) is drawn ON the finished surface.
- Triangle budget: at most 1560 triangles VISIBLE in any one state (live + its wear, or dead; crops: soil + one stage).
  Whole files, all states together, run from 920 to 4114 (`tris` and `trisPerNode` in the manifest).

## Node states (named nodes, toggled by `.visible`)
- `live` / `dead`: every resource node has both. `dead` is hidden at start (`states.hideAtStart`).
  Trees leave a stump, rocks leave rubble, the sand pit leaves a flat patch, fishing spots leave one calm ripple.
- Wear (his setWear stages 1..3), rocks (ore, gem, essence) - since 2026-12-06 the rock is MINED DOWN, no crack lines:
  the live body is cut into `rock` (the core) + `chunk_1`, `chunk_2`, `chunk_3a`, `chunk_3b`, listed in the entry's
  `leaves` as [rock, chunk_2, chunk_3a, chunk_3b, chunk_1]. The client's existing per-index hide rule (gltf_art.js
  LEAF_GONE [[], [4], [4,1], [4,1,2,3]], the same one trees use) then removes the top at wear 1, a side at wear 2, and
  another side plus the top again at wear 3: about 85 / 70 / 55 % of the live volume (measured on the mesh). Veins, runes
  and crystals go with their piece. `crack_1..3` (the `wear` list, shown cumulatively) are now broken chips at the foot.
  No client change is needed. Live looks as before: the pieces carry the uncut surface's normals, so no seam shows.
- Wear, trees: `notch_1..3` (stage n shows the first n), and `leaf_1..5` hidden by the same rule:
  `[]`, `[leaf_5]`, `[leaf_5, leaf_2]`, `[leaf_5, leaf_2, leaf_3, leaf_4]`.
- Crops: `soil` is always shown, plus exactly one of `stage_1`, `stage_2`, `stage_3`, `ripe`
  (his makeCrop(p, ripe): p < 0.4 stage_1, p < 0.75 stage_2, otherwise stage_3; ripe shows `ripe`).
- Stations have no depleted state.

## Shared shapes (recolour, not a new mesh)
- `ore_rock`: the 12 ore rocks use 3 lobed layouts (with their own vein and crack placement), assigned round the tiers
  in `resources.json` order (copper, tin, iron, gold, ...), so neighbouring tiers differ; within a layout only
  `stone` and `ore` change.
- `gem_rock`: the 9 gem rocks use the same 3 lobed base layouts, assigned round the tiers; only `stone` and `gem`
  change.
- Fishing spots share one mesh; `glow` takes the tool tint (net, rod or harpoon) and `fish`/`fish_belly` the catch.
- Each id still gets its own file, already coloured, so per-id loading works without recolour code.

## Clips (30 fps, loop, in place)
- `sway` on all 7 trees, 3 s, animates the `sway` node (pivot at the ground).
- `flicker` on `fire`, `furnace` and `range`, 0.5-0.6 s, animates the `flames` node.
- `jump` on every fishing spot, 2 s: the catch leaps out of the ring and dives back. It sits under the surface
  between leaps.

## Verified (2026-12-06, smooth set)
- Every file passed `gltf_validate` (0 errors).
- Every mesh node of every file passed MifBlender's `mesh_quality` gameReady check (no non-manifold edges, no
  inconsistent normals, no floating parts, no slivers) on the RE-IMPORTED .glb, i.e. on what ships: 62 of 62
  (`gameReady` per asset in `manifest.json`).
- Contact sheets (faceted original | smooth) in `lanes/fg-world-smooth/`: rocks_v2_ores.png, rocks_v2_gems.png,
  trees_v2.png, batch2..6 sheets.
- Not re-run on the smooth set: the three r187 GLTFLoader browser check (`lanes/fg-npcs-world/viewer.html`) that passed
  62 / 0 on the faceted set. Node names, states, clips and materials are unchanged, so it is expected to pass.
