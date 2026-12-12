# Art contract for the family browser MMO (every lane reads this first)

Private gift work. Nothing about this game goes into the MifBridge repo (code, docs, spec items, changelog, commits).
A MifBridge/MifBlender gap you hit is filed in generic words ("found on a low-poly monster export").
Work only under F:/MifAgents/osmays_hero/. His game is in ref/Runetism-m1-v0.88.0/ (his newest build; v0.86.0 beside it is older): READ it, never run npm, his server or his scripts.

## The look (approved reference: shared/style_reference_hero.webp)
Old-school fantasy MMO look, low-poly but SMOOTH (2026-12-06 12:0x, Mifsopo: "EVERYTHING made so far for the friend
seems rather BOXY, smoothen out and redo most of it"; this replaces the first contract's faceted/flat-shaded/blocky rule):
- Rounded, tapered, sculpted forms: curved limbs and bodies, soft round heads, tapering tails/ears/horns. No box
  primitive left showing as a body part, no visible cube corners, no stair-stepped silhouettes.
- SMOOTH shading with sharp edges only where the design has a real crease (blade edges, horn tips, armour rims):
  shade smooth + smooth-by-angle ~40 deg, custom normals exported. Silhouette must read curved from front, side, 3/4.
- Still no textures or normal maps; flat colour per role (below). Muted earthy palette (tan, brown, olive, dull blue).
- Faces: pets per QUALITY_BAR (big glossy eyes); monsters mean; NPCs/hero simple readable features.
- Triangle budgets (about 2x the first contract, spend them on curvature): hero body ~2000-3000, hair <=600,
  held item <=600, worn piece <=800, small monster/pet <=3000, big monster/boss <=7000, NPC <=5000, world node <=1600.
  A browser client draws this fine; spend triangles where the silhouette curves, not on flat areas.
- Designs are ORIGINAL, made from his game's own names and descriptions. Never copy another game's models, textures,
  characters or exact item designs. The look is the genre; the content is his.

## Units, axes, origin
- 1 unit = 1 tile (his client: Math.round(point.x)). Ground y = 0. Origin between the feet / under the centre of mass.
- Author at his makeHuman's pre-scale size: hero is ~1.68 units to the top of the head; his code then scales 0.92.
- glTF: +Y up, the character FACES +Z (Blender: Z up, faces -Y; the glTF exporter converts). Apply all transforms.
- One .glb per asset (or per family, with one named node per item - say which in your README).

## Materials (recolour contract)
- Flat colours only: MeshStandardMaterial in three, roughness 1, metalness 0. Each colour role is its own material
  named by ROLE, so his code recolours by name: skin, hair, eyes, shirt, pants, shoes, metal, metal_trim, wood,
  leather, cloth, gem, glow (emissive), bone, fur, fur_dark, scale, flesh, accent.
- Metal tier items share one mesh; the tier is a recolour of `metal` (his metalOf()/NEW_METAL tables in art.js
  give the hex per tier). Only build a new mesh where the SHAPE differs.

## Skeleton (hero, NPCs, worn armour, humanoid monsters) - shared/skeleton.json
Bone names and rest positions are fixed there. Worn armour and NPCs skin to these bones, so the names never change.
Attach bones (no deform): attach_mainhand (character's RIGHT hand), attach_offhand (LEFT hand), attach_head, attach_back.
A held item's own origin is its grip point, +Y along the handle toward the head of the tool/blade.

## Animation
- 30 fps, in place (no root motion), clip names lowercase: idle, walk, run, attack, death, plus lane-specific ones.
- His server tick is 600 ms; a swing/attack hit lands at ~0.38 s (his client's swing is 380 ms), whole clip 0.6 s.

## How every lane works
- Own headless Blender on YOUR port (assigned in your brief): copy work/serve.py with your port, and use work/bl.py
  (set HERO_PORT=<your port>) - typed MifBlender ops, each logged. Check nothing listens on the port first; stop it
  by PID only. The shared MCP server's Blender (8861) belongs to another lane - never drive it.
- Read F:/MifAgents/STANDING_RULES.md (sections 2, 3, 8, 10) and the Blender book chapter for each step
  (F:/MifAgents/training_kit/books/blender/manuscript/). Write the book check the Stop hook asks for.
- Render and LOOK before calling anything done (organic work fails without a look). Put a contact sheet in your
  lane folder for each batch.
- Verify every .glb by loading it with three r187 (his vendored copy is in ref/.../web-prototype/vendor) in the
  browser pane, or at least bl_gltf_validate plus a re-import count.
- Report to lanes/<lane>.md; message the hero lane (the session that started you) only when blocked.

## The repo (2026-12-06, Mifsopo: only the true reference and final work)
This folder is the private repo github.com/mifsopo1/runetism-art, which his friend will be invited to. Lanes do NOT
commit or push; the hero lane commits finished, verified work only. Drafts, test renders, contact sheets and scripts go
in your lane folder or in `out/<category>/wip/` and `sheets/` (both ignored). A file in `out/` outside wip/ and
sheets/ means "final and verified".
