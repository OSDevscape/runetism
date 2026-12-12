# Using the 3D art in the game client

This folder lets the game use the new low-poly models (`.glb` files) without rewriting the client. You can switch it on
one kind of art at a time, and anything that has no model yet keeps the art the game draws today.

## What is here

| file | what it is |
|---|---|
| `gltf_art.js` | The adapter. A drop-in for `art.js`: it offers the same functions with the same arguments (makeHuman, holdTool, makeMonster, makePet, makeNpc, buildScene, makeCrop, makeFire, makeLogPile, iconUrl) plus `cardArtUrl`. Everything else in art.js is passed through untouched. |
| `gltf_art.patch` | The small change to your client: 12 changed lines in 5 files (below). |
| `client_copy/` | Not included in this repo (it was an old 0.88.0 copy of the client). Make a fresh one by running `out/web_client_patch/apply.py` on a copy of `02-Game_Client/web-prototype`. `cards_check.html` expects it at `out/integration/client_copy/`. |
| `harness.html` | A test page that runs your real `art.js` plus the adapter with no server: players with gear walking, fighting, mining, chopping and fishing, a monster fight, pets, NPCs, rocks, trees, fishing spots, stations, crops and a fire. |
| `cards_check.html` | A test page that shows the new item icons next to yours, and cards (normal, foil, alt art) in your real card frame. |
| `lineup.html` | A test page that puts every held item in a hand, in a grid, to check which way each one points. `?off=held` draws your own procedural items in the same spots to compare. `?mode=weapon` (equipped) or `?mode=tool` (gathering), `?ids=<regex>`, `?turn=-1.5708` for a side view. |
| `world_check.html` | A test page that loads every world model with your three r187 loader, checks the manifest's nodes, clips and materials exist, and draws each state (live, wear, depleted, crop stages) in one sheet. |
| `rock_wear.html` | A test page that places every rock with chunks through your `buildScene` and the adapter, checks each manifest's nodes, triangle counts and materials against its model, and draws wear 0 to 3 with the adapter's own `setWear`. |
| `dispose_test.html` | A test page for `disposeModel`: it builds and disposes a batch of every model kind in a loop and checks that GPU memory returns to the same numbers each time while other models keep drawing. |
| `make_index.py` | Writes `art_index.json`, the list of every manifest file (some kinds of art have more than one). Run it after copying in new art. |

## How it works (short version)

- The adapter first calls **your** function (your `makeHuman`, your `buildScene`, ...), then swaps the new model into the
  same spot. So everything your code relies on is still there: `userData.parts` (legL, legR, armL, armR, hand, weapon,
  weaponPose, toolG and the rod `tip`), the node `live`/`dead` groups and `setWear`, `userData.flames`, the pick data.
  Your `animateEnt`, `holdTool` and `fishLine` work unchanged.
- **Per item fallback.** If a model is missing, broken or still downloading, your own drawn version is shown; when the
  model arrives it replaces it in place. Nothing waits for downloads.
- Each model is recoloured by **material name** (metal, wood, leather, skin, hair, shirt ...) from the colours in its
  manifest, so one sword shape serves every metal tier.
- Animated models (tree sway, fire flicker, the fish that jumps, monster clips) are moved by the adapter's own small
  timer, so your `frame()` needs no change.

## Switching it on

1. Copy the art into your client: the folders `held`, `worn`, `hero`, `monsters`, `pets`, `npcs`, `world`, `icons`,
   `cards` and the file `art_index.json` go into `web-prototype/art/`.
2. Copy `gltf_art.js` into `web-prototype/`, and copy `tools/three-r187-addons/loaders` and `.../utils` into
   `web-prototype/vendor/addons/` (the glTF loader from the same three.js version you already ship, r187).
3. Apply the patch (`git apply gltf_art.patch` from `web-prototype`, or make the edits by hand; they are tiny):
   - `index.html`: the import map gets `"three/addons/": "./vendor/addons/"`.
   - `client.js` and `bestiary.js`: import from `./gltf_art.js?v=1` instead of `./art.js?v=50`.
   - `client.js` `animateEnt`: one line at the end, `if (model.userData.drive) model.userData.drive(e, t);` - this lets a
     monster model pick its idle / walk / attack / death animation. Without it monsters still show, just always idle.
   - `plugin_tcg.js` + `tcg_ui.js`: card art asks `cardArtUrl(card, variant)` first (the rendered portrait; the alt-art
     variant gets its own pose) and falls back to your `cardArt`.

### One kind at a time
Before the client loads, you can keep some kinds on your drawn art:
```html
<script>window.GLTF_ART = { off: ['monsters', 'world'] };</script>
```
Names: `hero`, `held`, `worn`, `monsters`, `pets`, `npcs`, `world`, `icons`. Other options: `base` (where the art folder
is, default `./art/`), `preload` (default true: start downloading every listed model at once, 6 at a time).
In the browser console, `gltfArtStatus()` lists which ids came from a model and which fell back to your art.

## Players: body, armour and held items
- Until the hero body model is delivered, players keep **your** body; held items (weapons, shields, quivers, tools)
  already use the new models in your hand/weapon groups, with your hand poses.
- When the hero model is in, players use it. Your walk and swing code still drives it: `parts.legL` etc. are kept as
  simple objects, and every frame the adapter turns the matching bone (thigh, upper arm) by the same angle.
- Armour on the new body is all-or-nothing per player: if any worn item that player has on is missing a model, that
  player is drawn entirely with your art, so nobody shows a hole.

## Icons and card pictures
- `art/icons/<item id>.png` are 24 x 24 like yours (drawn with your dark outline), so they fit every place `iconUrl`
  is used. Items without a 3D model (ores, fish, food, runes, ...) keep your drawn icons.
- `art/cards/<kind>/<id>.png` is the card portrait and `<id>_alt.png` the alt-art one. Foil stays your CSS shine.
- `art/icons/coverage.json` says, per kind, how many ids have a model and how many have icons/cards.

## Testing without the server
Serve the art repo folder with any static server (for example `python -m http.server 8790` in it) and open
`/out/integration/harness.html`. Useful address options: `?view=fight|gear|fish|world|npc|farm|armour`, `?off=held`
(compare with your art), `?wait=0` (build before models load, to see them swap in), `?mon=<monster id>`, `?pet=<pet id>`.

## Icon and card lists
`out/icons/manifest.json` lists the item icons and item cards. `out/icons/manifest_creatures.json` lists the monster, pet and NPC cards. The adapter reads both and merges them, and either one can be missing, so the item set can ship on its own.

## The committed art index
`out/art_index.json` in the repo is written by `python out/integration/make_index.py --committed`: it lists only
manifests and models git tracks, and a category with nothing committed gets `[]`, so the client never asks for art
that is not in the repo and keeps his drawn art there. Run it without the flag for a local index of everything on disk,
and do not commit that one.

## Freeing a model you remove (`disposeModel`)
Models share geometry and materials through the adapter's caches, so a plain `geometry.dispose()` walk would break other models. Use this instead wherever an entity leaves for good:
```js
import { disposeModel } from './gltf_art.js?v=1';
scene.remove(e.mesh); disposeModel(e.mesh);   // frees only what this model owns; safe to call twice
```

## Town art (fg-town)
`out/world/manifest_town.json` lists the town models: `guild_house` (4 guilds, turned 180 deg for west doors), `chest_storage`, `chest_community`,
`market_stall`, `door_out`, `door_in`, `farm_plot`, `decor_<style>` for the guild interiors (crate, barrel, board, banner, table, stool, cauldron, brazier,
campfire, rack, sack, plant, statue, bookshelf, logpile, orepile, chopblock, cart, net, boat, fishrack, trough, planter, scarecrow, target, clothrolls,
mannequin, trophy, capestand), `guild_rug` (laid over the guild floors' rug tiles, lifted onto the terrain, colours from the tile chars), `stairs_spiral_both|up|down`, and `scatter_*` ground detail (tufts, flowers, pebbles, cobbles).
`gltf_art.js` `buildScene` calls `townUpgrade` (swaps his boxes for the models, keeping pick data, labels, the canvas sign and banner icon planes, the
crop holder and lock, the keeper and the collision box) and `townGround` (instanced scatter on the plaza; the terrain mesh and tile colours are untouched).
Anything without a model keeps his drawn art. Not modelled: altars, portals, ropes, plain stairs, rune-realm decor, cliff walls.
