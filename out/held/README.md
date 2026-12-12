# Held gear (lane fg-held-gear)

Every item with `slot: mainhand` (63), `slot: offhand` (10 shields), `slot: ammo` (3 quivers) and every `tool` item (33):
**109 ids**, built from **26 distinct shapes** in **7 family files**. A metal tier, wood type or rune element is a
recolour, never a new mesh.

| file | nodes (one per distinct shape) | items |
|---|---|---|
| blades.glb | sword, wardens_edge, dagger | 21 |
| pick_hatchet.glb | pickaxe, hatchet | 20 |
| shields.glb | shield | 10 |
| bows.glb | shortbow, longbow | 14 |
| staves.glb | staff, battlestaff, archstaff, stormstaff, starstaff | 28 |
| tools.glb | net, fishing_rod, harpoon, tinderbox, trowel, watering_can, hammer, knife, needle, chisel, ring_mould, amulet_mould | 13 |
| quivers.glb | quiver | 3 |

## Using it
1. `manifest.json` -> `items[id]` gives `file`, `node`, `attach` bone, and `colours` (hex per material role).
2. Load the file once, `scene.getObjectByName(node).clone()`. Every node sits at the file origin (they overlap in the file).
3. Clone the node's materials and set each one's colour from `colours[material.name]`; for `glow` set `emissive` too.
   Materials are named by role: metal, metal_trim, wood, leather, cloth, gem, glow, accent (roughness 1, metalness 0, flat).
4. Add it to the `attach` bone (`attach_mainhand`, `attach_offhand`, `attach_back`) with zero position/rotation.
   Keep the node's own rotation: `shield` is turned 1.1 rad about +Y (face toward forward-left, outboard of the arm). A
   forward-facing 0.63 m disc beside the left hand has to pass through the left thigh when the arm swings back and the
   leg swings forward (the game's walk), so the turn is part of the item, not of the rig.
   Other items carry a node offset for the same reason (measured with his walk and hit swings, bare and in plate):
   bows 5-6 cm outward, 5 cm forward, tilted 0.6 rad top-forward (the limb ran up through the forearm); staves 6 cm
   outward, 6 cm forward, 0.15 rad; sword and dagger 3.5 cm outward (pommel into the cuirass hem); tinderbox and the
   two moulds 4-7 cm along their own +Z; watering can 3 cm and rod 4 cm outward; quivers sit at their
   original height (2026-12-07, Mifsopo/coordinator chose option B: the hide hood has no back mantle instead; the
   f28f81f quiver 7 cm lower is kept in wip/quivers_f28f81f.glb). Quivers carry `seat` in the manifest: metres to move
   the quiver forward (+Z) by the worn body item's family (`none` = bare), so it rests 5 mm off that torso's back; the
   adapter applies it. Icons framed from these nodes should
   reset the node transform first.

## Axes and origin (glTF / three.js)
- Origin = the grip (centre of the fist). +Y runs up the handle toward the blade/head (skeleton.json attachConvention).
- +Z = the character's forward: blade edges, pick points, hatchet bits, bow belly and shield face point +Z;
  a bow's string and a net's bag sit toward -Z. +X = the character's left.
  This assumes the attach bone's rest frame lines up with the character (Y up, Z forward); if the rig's bone roll
  differs, one fixed rotation on the attach fixes every item.
- Staves and bows are gripped mid-shaft (like his makeHuman); swords/tools near the bottom of the handle.
- Palm items (tinderbox, ring_mould, amulet_mould): origin at the bottom centre, +Y = the top face (his "box" pose).
- quiver (`attach_back`): origin on the tube side that touches the back, tube centred +0.085 behind it (-Z), upright;
  tilt it in the rig if wanted.
- `fishing_rod` has `tip: [0, 1.23, 0]` in the manifest (his `userData.tip`, for the line).

## Sizes and budgets
Authored at his pre-scale size (hero ~1.68). SMOOTH contract (STYLE 12:0x, redone 2026-12-06 12:31): largest item 564 tris (stormstaff), every node <= 600; round parts shade smooth, blades/gems/star keep flat creases.
Material: MeshStandardMaterial({color, roughness: 1, metalness: 0, flatShading: false}). Keep flatShading OFF: the round parts carry smooth normals (smooth contract) and flatShading would facet them again.
Sword 1.08 long, dagger 0.57, pickaxe 0.87, staves ~1.8-2.0, shortbow 0.95, longbow 1.3, shield 0.63 across.

## Colours
From his own tables: METAL/NEW_METAL (tiers), NEW_TREE logs + thorn/greyoak (bows), RUNE_COL + COMBO_COL (staves:
glow = the rune, accent/gem = the two parents of a combo rune), his quiver icon colours. `metal_trim` = the tier at 68%.

## Verified
- `gltf_validate`: 0 errors, 0 warnings on all 7 files.
- three r187 (his vendored `three.module.js` + GLTFLoader r187 from `tools/three-r187-addons/`): all 7 files load,
  109/109 manifest ids resolve to a node, every colour role exists as a material on that node, no node over 600 tris,
  0 errors (`_check/check_result.json`). Re-run: `python out/held/_check/server.py 8794`, open
  `http://127.0.0.1:8794/out/held/_check/check.html` (add `?shapes=1` for the per-shape sheet).
- `contact_sheet.png` (all 109 items, recoloured by the manifest), `contact_sheet_shapes.png` (26 shapes close up).

Source: `_check/shapes.py` (geometry), `_check/build.py` (typed MifBlender ops), `_check/manifest.py`.
