# Worn gear (head, body, legs, hands, feet, back, neck, ring): 232 items

## Files
| file | family | items | meshes |
|---|---|---|---|
| `worn_plate.glb` | metal melee sets: bronze, iron, steel, cinder, gloom, emberite, voidsteel, starsteel, dawnsteel, aether (helm, body, legs, gauntlets, boots) | 50 | 22 |
| `worn_hide.glb` | ranged sets: leather, studded, steel_hide ... aether_hide (coif, body, legs, vambraces, boots) | 50 | 7 |
| `worn_cloth.glb` | magic sets: linen ... starweave (hat, robe_top, robe_bottom, gloves, slippers) | 50 | 14 |
| `worn_outfit.glb` | skilling outfits: lumberjack, prospector, angler, blacksmith, chef, pyro, harvester, archer, tailor | 45 | 21 |
| `worn_capes.glb` | the 19 skill capes incl. maxed_cape | 19 | 17 |
| `worn_jewelry.glb` | amulet_of_* and ring_of_* (tides, gales, embers, bedrock, moon, sun, star, void, dawn) | 18 | 18 |
| `manifest.json` | EVERY worn item id -> `file`, `mesh`, `roles` {role: hex}, `covers`, `slot`, `set` | 232 | 99 |
| `contact_*.png` | every set on the hero: front, back, walk, attack, run, arms-up (three r187 renders) | | |
| `oldnew_*.png` | OLD (first, faceted contract, 03:12) beside NEW (smooth contract on the RIG FINAL body) | | |
| `reference_iou.json` | silhouette IoU against the reference turnarounds (front / side / back) | | |
| `old_flat/` | the first-contract contact sheets (03:12) and the first smooth pass (smooth1217_*). The old .glb files were rebuilt in place and are not kept | | |

**Status (2026-12-06):** final, promoted from `wip/` on the coordinator's word. Fitted to RIG FINAL: `shared/skeleton.json`
v3 and `out/hero/body.json` as of 12:21 (2324 tris). Smooth contract (STYLE 12:0x): every piece <= 800 tris, shaded
smooth; gems, emblems, wings, fins and spikes' bases keep hard creases. gltf_validate 0 errors / 0 warnings on all 6;
three r187 loads 232/232 with 0 errors and no missing bones.

One `.glb` per family. Inside, one armature `worn_rig` (bone names and rest positions = `shared/skeleton.json`) and
one **named skinned mesh node per distinct shape** (`manifest.meshes`). Items that differ only in colour share a mesh
(metal tiers, hide tiers, cloth tiers, outfit legs/gloves/boots); set flair (helm crests, horns, crown, wings,
shoulder spikes, chest emblems, cape emblems, pendant shapes) is real geometry per set.

## Materials: recolour by role name
Materials are named by ROLE: `metal`, `metal_trim`, `leather`, `cloth`, `accent`, `gem`, `glow`, `wood`, `eyes`.
The colours baked in the glb are only the family's first item; always take the hex from `manifest.items[id].roles`.
Material: `MeshStandardMaterial({color, roughness: 1, metalness: 0, flatShading: false})`. Keep flatShading OFF: the
pieces carry smooth normals (smooth contract), and flatShading would facet them again; `glow` also
gets `emissive = color`. Tier colours are his own (art.js METAL/metalOf, content.js NEW_METAL/CLOTH_COL/HIDE_ARMOR/
CAPE_COL, flair.js set accents) so every set keeps its identity.

## Putting a piece on the hero (three r187)
The piece's skin uses the same bone NAMES as the hero. Rebind by name, using the HERO's bone inverses (so a bone roll
difference between the two rigs cannot twist anything):
```js
function wear(hero /* the hero SkinnedMesh */, node /* gltf.scene.getObjectByName(entry.mesh) */, roles) {
  const byName = {}; hero.skeleton.bones.forEach((b, i) => (byName[b.name] = i));
  const parts = []; node.traverse((o) => o.isSkinnedMesh && parts.push(o));   // one per material when >1 role
  return parts.map((sm) => {
    const bones = sm.skeleton.bones.map((b) => hero.skeleton.bones[byName[b.name]]);
    const inv = sm.skeleton.bones.map((b) => hero.skeleton.boneInverses[byName[b.name]].clone());
    const mats = [].concat(sm.material).map((m) => flat(parseInt(roles[m.name].slice(1), 16)));
    const m = new THREE.SkinnedMesh(sm.geometry, Array.isArray(sm.material) ? mats : mats[0]);
    hero.parent.add(m); m.position.copy(hero.position); m.quaternion.copy(hero.quaternion); m.scale.copy(hero.scale);
    m.bind(new THREE.Skeleton(bones, inv), hero.bindMatrix); m.frustumCulled = false; return m;
  });
}
```
`covers` lists the hero body parts a piece hides (`hair`, `head_top`, `neck`, `torso`, `upperarms`, `forearms`,
`hips`, `thighs`, `shins`, `hands`, `feet`, `ankles`); map them to the hero lane's body-part hide groups. Helms,
hats, coifs and outfit hats cover `hair` (the hair otherwise pokes through). `robe_bottom` covers `hips`,
`thighs` and `shins` (2026-12-06 clip pass: the legs crossed the skirt in every step; the skirt now follows the
legs to the hem instead).

**Slot rules for the adapter** (coordinator 2026-12-06/07): hide the ring when the hands slot is filled; hide the cape (back slot) while a quiver is in the ammo slot (both hang on the back; `out/integration/gltf_art.js` gltfHuman). Amulets: when
a body item is worn, show `items[amulet].over[<family of the worn body item>]` (plate / hide / cloth / outfit, all
in `worn_jewelry.glb`, same roles) instead of `mesh`; the over-armour chain rides outside that family's collar and
the pendant hangs above the tier emblem. Clip check: `lanes/fg-worn-gear/clip.html` (results in `clipcheck/`: `final_clip_<family>.png` close up,
`final_clip_<family>_far.png` at game distance, `final_clip_summary.txt` the before/after table). Shoulder plates are
weighted 70% upper arm / 30% chest as one rigid piece (they turn less than the arm).

**Hems in the game's walk** (2026-12-06, measured in the game's own limb swing, thigh +-0.75 rad): plate, hide and
robe tops end at the hip joint with a shallow V front and back, so the legs' waistband shows as a belt; outfit coats
keep a long flared hem that follows the thighs; aprons end mid-thigh, each half following its own thigh; capes flare
back at the hem, clear of the trailing leg; plate greaves are slimmer below the knee so any boot shaft sits outside.

**Refit to the final hero** (2026-12-07, hero e9747c3, audit over 153 combos): 0 crossings >= 3 mm in the game's poses
(was 69, worst 31 mm) and in the walk clip. Long apron panels hang from the waist on the robe skirt's own weights, so an
apron over a robe skirt moves with it and no longer folds out flat; the bib ends at the waist. Below the knee the back
half of a robe skirt follows the shin, so a foot kicking back stays under the hem. Coat hems ease off the thighs at the
centre back. Robe sleeves bell out from mid-forearm, over any gauntlet cuff. The hide coif is egg-shaped to a soft peak
(it read as a column from behind) and the angler visor is a rounded arc. Quiver question, option B (coordinator for
Mifsopo): the hide coif has no back mantle (the cowl folds onto the nape behind) and quivers keep their original height, seated per body family
(held manifest `seat`). The cloth hat's brim tips up 7 degrees at the back so the arrow tips pass under it. Left: the run clip's high knee (0.95 rad with a
forward lean) still meets body hems at the hip; the game does not play the clips yet.

## Axes, units, origin
Blender authoring: Z up, faces -Y; the glTF is Y up, facing +Z. 1 unit = 1 tile, pre-scale (his code scales 0.92).
Pieces are modelled in place on the hero (origin at the feet, same as the hero), so they need no offset.
Rings sit on the LEFT fist (offhand side; the right hand holds weapons). Amulet pendant rests on the upper chest.
For icons, frame the mesh node's bounding box (rings are ~0.06 wide, amulets ~0.3).

## How it is made (re-run if the hero body or skeleton changes)
`lanes/fg-worn-gear/`: `geo.py` (low-poly primitives + skin weights computed from the bone chains), `glyphs.py`
(emblems, from his flair.js glyphs), `body.py` (measures the hero body mesh so every piece sits at a set offset
from it), `pieces.py` (every shape), `catalog.py` (every id -> mesh + role hexes), `gen_all.py`, `build.py` (typed
MifBlender ops on my own Blender: create_armature, create_material, create_mesh with vertex groups, set_parent
ARMATURE_NAME, export_scene, gltf_validate), `make_manifest.py` (fails on any missing id), `view.html` (three r187
check + contact sheets), `iou.py` (reference comparison). Pauldrons are rigid on `upperarm_<s>`; arm armour uses the
`armT_<s>` chains (2 cm chest blend) so a raised arm rotates its plates instead of stretching them. To rebuild: `python gen_all.py && python
make_manifest.py && python build.py hide plate cloth outfit capes jewelry`, then re-run the view sheets.
