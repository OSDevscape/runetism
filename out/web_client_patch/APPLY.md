> **In this repo:** the kit lives in `out/web_client_patch/`. Run `python apply.py <copy of 02-Game_Client/web-prototype>` (`--css` for CSS only, `--undo` to revert). The 128px item icons (round 9b) and the matching `gltf_art.js` loader are not in this commit; they follow when the icon sheets are approved. Until then the client falls back to the 24px icons and your sprites, so nothing breaks.

# UI layer: "Hearthstone" look + phone layout + mockup-A shop / quest / pack layout

What it is: three small CSS files in `ui/`, linked from `index.html` after the game's own `<style>`:
- `ui/layout.css`   sizes, readable text floor (nothing under 12px), wider dock, shop rows, the **phone layout** (<= 760px wide:
  top bar with minimap/orbs, tab bar + sheet at the bottom, chat under the top bar, every pop-up a bottom sheet that fits).
  Look-neutral. Same for every look.
- `ui/theme-hearthstone.css`  the look: re-colours the game's own variables (--stone, --edge, --gold ...) and skins slots, tabs,
  buttons, plaques, chat. 
- `ui/theme.css`  one line: `@import url("theme-hearthstone.css");`. **Swap the look by changing that line** to another file with
  the same variable block (`theme-flat.css` = B, `theme-hybrid.css` = C, not built yet; the mockups in mockups/ show them).

Apply (to a COPY of his client folder):
    python apply.py <path to a copy of web-prototype>            CSS + the three client.js edits below
    python apply.py <path> --css                                  CSS only (look + phone layout, no game code touched)
    python apply.py <path> --no-move                              everything except the walking change below
Undo: `python apply.py <path> --undo` (removes the two links, restores client.js from client.js.orig). Safe to run twice.
It always edits from `client.js.orig` (a copy made on the first apply) and each edit is an exact-anchor replacement: on a
different game version an anchor is not found exactly once, it stops and changes nothing. `ui/` stays in place after undo
(unused). Cache: the links carry `?v=2`; bump it when the files change.

## What the client.js edits change (reference diff: `client.js.diff`, 8 hunks; edits live in `client_edits.py`)
Existing DOM building and event wiring is extended, nothing parallel is added. Server messages are unchanged
(shopBuy / shopSellItem / questStart / questFinish / talk), the same S.* state is used.
1. `renderInv`: the Pack gets a "Pack  n / slots" header above the same slot grid.
2. `openShop`: resets the new `S.shopTab` and `S.shopBuyQty` when the shop opens.
3. `renderItemPanel`: when the item panel was opened from the shop (`ctx==='shop'`) it hides the separate pop-up, because the
   shop now shows the detail inline. Other contexts (npc, guild, bag, slayer, bank) are untouched.
4. `renderQuest`: giver line with difficulty / length / state chips, checklist in two columns with check boxes, reward cards
   (icon + text, split from the same reward string), Later / Close, optional Shop, Start (same ids qGo, qShop).
5. `renderShop`: Buy / Sell / Quests tabs, item-card grid, detail pane (big icon, description, price, you own, sells back),
   quantity stepper with All, Buy / Sell button. Sell keeps `S.shopQty` and sends `shopSellItem {item, qty}`; Buy sends the
   panel's own `panelOffer(...).send(n)` with n clamped 1..28 (the server limit). The stepper's + and All are disabled for non-stackable items,
   as the old panel only offered x10 for those. The empty-stock message is kept. The Quests tab keeps its delegated click handler.
Skills: the grid comes from CSS (3 columns) - no JS. HUD / pack: CSS plus edit 1.

## Walking that answers at once (patch/move_edits.py, 6 more exact-anchor edits in lerpEnt and handleHeldKeys; `--no-move` skips them)
Measured first (own scratch server, WASD via key events, 12 trials with random phase against the 600 ms server tick): the first
motion came 282-461 ms after key-down (median, max 626) because the server only steps on its next tick and the client drew nothing
until then; after key-up he kept walking a median of 1.3 s (max 1.9-2.2 s, ~3.5 tiles) because the client had asked for a tile
3 ahead and the server finishes that path.
Fix, client side only (the server is still the authority, its messages and ticks are unchanged):
1. The first frame after key-down starts moving and animating the local player toward the tile being requested (prediction at
   the server's pace, 1 tile per tick, 2 when running), only if the straight line to that tile has no blocked tile.
2. On key-up the player stops on the nearest tile in its walking direction (or the server's own tile if the server is already
   past it), sends `move` to exactly that tile (so the server stops there and never walks back), and holds the picture there
   until the server arrives (max 1.5 s), then hands back to the normal interpolation from where it stands (no jump).
3. If the server disagrees (blocked, teleport, more than 4 tiles apart) the prediction is dropped and the normal interpolation takes over.
Result, same method: first motion median 73 ms (max 85) at 23 fps, i.e. one or two frames; stop median 43 ms (max 196); extra tiles
walked after key-up median 0.24 (was 3.5); pullback at most 0.2 tile; the drawn player always ends exactly on the server's tile.
Mid-walk speed is steady (10th percentile 3.29 tiles/s, before 0.00: it used to pause between ticks). Regression runs: walking into a
wall (routes round it as before), changing direction mid-walk, a 60 ms tap, click-to-move: no console errors, no frame jump over 0.4 tile.
Not changed: click-to-move still waits for the server tick for its first step; this patch is for WASD. With a real network
delay the old delay would be longer by the round trip and the new start would stay as short.

## Tested (headless Chrome, 1440x900 and 375x812, against his offline proto-server, old UI vs new UI)
Quest: open, Later, reopen, Start; shop: sell tinderbox (All), sell dagger x2, buy hammer, buy air rune x10 (stackable), buy All
(28 for 112 gold); close with X and with Esc. Gold and pack match the old UI for the same actions. Console: 0 errors in the new
UI (the old baseline copy only shows 404s for art it does not have).

Known limits: the Adventurers' Guild info box is a floating plugin panel and can sit over a dialog (same in the old UI; it is
hidden on phones); the gear tab keeps his markup; the Pack's white sack icons are an icon-art fallback, not styling; admin tab
and TCG pop-up are only lightly re-skinned. Not tested on a real phone (touch drag, soft keyboard).

## Round 6: Log out, Remake, switching character (`account_edits.py`, optional `server_relook.py`)
- **Log out** was already in his client but only at the bottom of the Settings tab. Now there is an account bar at the top of the
  side panel: your name, **Remake**, **Log out**. Log out revokes the saved login on the server, clears "remember me", and reloads
  to the login screen. The Settings button uses the same function.
- **Switching character.** The server keeps ONE character per account (`characters/<name>.json`), so a real in-game character list
  is not possible without a server rewrite. Smallest working version: Log out, then the login screen shows "Switch character:"
  with the last 6 names used on this browser (names only, stored in localStorage `osd.recent`, never passwords) and a "+ New"
  button (fills a random free-looking name, you pick a password and press Create account). Click a name, type its password, Log in.
- **Remake** (change hair / eyes / skin / clothes on the same character). Two clicks ("Sure?") send `{type:'relook'}` and open the
  creator. Without a server change the server still refuses the change unless you stand next to Poppy the Stylist.
  `python server_relook.py <proto-server/src/game.js>` (backs up to game.js.orig, `--undo` restores) lets ONE look change through
  for 500 ms after the Remake button, then closes again. It needs a server restart; his files are only touched by him.
- Client-only route, no restart: walk to Poppy, or log out and use "+ New" to make a fresh account.
- Not stored anywhere: passwords. Nothing is sent to the server by the switcher itself.
- `--no-account` leaves all of this out. Tested headless (1100x700 and 375x812): bar visible, Remake refused/accepted as described,
  second change refused, Log out kills the old token on the server, chips list the names, "+ New" works, password relogin keeps the look.

## Round 8 (signs, icons, floating box)
Edits made straight in the scratch client (backups `art.js.orig_r8`, `skillicons.js.orig_r8`, `icons.js.orig_r8`; diffs in `r8_*.diff`, apply with `patch -p0` style or copy the three files):
- `art.js`: guild signboard is a painted plank board with a gold-edged border, the guild name, three icon plates; the floating door label is dropped for guild doors.
- `skillicons.js`, `icons.js`: skill and tab icons are drawn as vectors at 96px (HI = 4) instead of 24px pixels.
- `ui/theme-hearthstone.css`: smooth scaling for tab/skill icons; `ui/layout.css`: floating boxes clear the wider side panel. index.html links are now `?v=4` (apply.py updated).
No server restart needed: reload only.

## Round 9 (HUD orbs, skills header, phone labels)
- `client_edits.py`: the HP/RUN orbs set a `--f` fill variable instead of an inline gradient (RUN also gets class `off` when walking); renderSkills gets a header with Total level and Combat (the server's combatLevel formula).
- `ui/theme-hearthstone.css`: glossy orbs (fill with meniscus, glass highlight, SVG icon, number plate), zone plaque, level badges, parchment skills header.
- `ui/layout.css`: floating boxes sit under dialogs (#hud z-index 4, boxes 3), RUN orb offset, phone tab bar text labels, phone orb/zone positions. Links are now `?v=5`.
- Dialog, shop and quest headers already carried the parchment plaque (the `.modal h3` rule from round 3); verified live, nothing added.
- Reload only; no server restart.

## Round 9b (128px item icons)
- `tools/render_icons128.py` (+ `run128.py`, own Blender on 8898): the 341 held/worn item icons rendered again at 384px and reduced to 128px with a 2px outline, same camera and light as the icon lane, 16 samples, into `lanes/fg-ui/icons128` (nothing in out/). `manifest128.json` lists them; a second lane may add `manifest128_extra.json` in the same folder (same format, same look) and `iconUrl` in gltf_art.js merges both.
- Scratch client: `art/icons128` is a junction to that folder; `gltf_art.js` (backup `gltf_art.js.before_r9`) prefers icons128, then the 24px render, then his sprite. Fallback sprites become blob: URLs so the CSS keeps them pixelated while the 128px ones scale smoothly.
