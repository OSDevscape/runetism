# Runetism plugin system (build 0.13.0)

A RuneLite-style sidebar of small tools. Each plugin has an icon, a name, a panel, optional settings and an optional floating overlay. Players switch plugins on/off in the **Plugins** (gear) panel at the bottom of the sidebar. Panels can be opened together, collapsed (▾), widened (⤢), closed (✕) and configured (⚙) without pausing the game. Opening a panel, typing in it and clicking it never moves your character, and WASD keeps working unless a text box has focus.

## Files
| File | Job |
|---|---|
| `02-Game_Client/web-prototype/plugins.js` | The framework: registry, sidebar, panels, overlays, settings UI, manager, storage adapter |
| `.../plugins_builtin.js` | The three built-in plugins (Player Lookup, Lootbag, Skills XP) |
| `.../plugin_discord.js` | Discord Notifier plugin |
| `03-Game_Servers/proto-server/src/game.js` | The game systems plugins read: `lootbag` (real storage), `profileOf`/`lookup`, achievements, privacy flag |
| `06-Game_Data/config.json` | `lootbag` (slots, history size) and `rarity` tiers |
| `06-Game_Data/achievements.json` | Achievement list (derived from stats, so no new tracking) |

## Adding a plugin (the whole job)
1. Add a `registerPlugin({...})` call (in `plugins_builtin.js` or a new file imported by `client.js`).
2. That is it. The icon appears in the sidebar and in the manager automatically.

```js
registerPlugin({
  id: 'mytool', name: 'My Tool', tagline: 'Shown in the manager',
  icon: (c, art) => { art.circ(c, 12, 12, 8, art.GOLD); },           // 24x24 canvas; helpers: art.poly, art.circ, colours
  settings: [{ key: 'big', label: 'Big text', type: 'bool', default: false }],   // bool | select (options:[[v,label]]) | skills
  panel:   { live: false, watch: false, render(el, api) { el.innerHTML = '...'; } },
  overlay: { setting: 'overlay', render(el, api) { ... } },           // optional; shown when settings.overlay is true
  onWelcome(api) {}, onEvent(ev, api) {}, onMessage(m, api) {}, onState(api) {},
});
```
* `panel.live` redraws once a second; `panel.watch` redraws when game state (pack, bag, skills) changes. Otherwise call `api.refresh()`.
* Redraw only what changed if the panel has buttons (the Lootbag compares HTML first) so clicks are never lost.
* `api.S` = game state (read only: `S.me.inv`, `S.me.skills`, `S.me.lootbag`, `S.info.defs`...). `api.send(msg)` talks to the server. `api.settings.get/set`, `api.data.get/set` persist per player. `api.host` has `esc`, `iconUrl`, `toast`, `skills()`, `xpTable()`, `levelOf(skill)`, `drawAvatar(profile)`.
* A plugin never edits another plugin or game rules. If it needs new data, add a server message (see `lookup`) and read it in `onMessage`.

## Built-in plugins
* **Player Lookup**: type a name (suggestions appear), see avatar, online/offline (or last seen), combat level, total level, total XP, every skill level and XP, slayer stats, achievements, quests, guild. "View my own profile" is one tap. Setting "Let others see my profile" (on by default); a private profile shows only name and online status.
* **Loot Tracker** (0.13.3, renamed in 0.13.4): the kill/loot tracker. Every kill is recorded per monster with everything it dropped (picked up or not), kills, and loot value. Hide items (e.g. bones) so they leave the list and value; collapse any monster or use Collapse all / Expand all; Reset tracker. Items are coloured by rarity (`config.json → rarity`). The old 24-slot Bag view was removed; the server still has the `bag` storage messages but no plugin uses them.
* **Skills XP** (0.40.2: **right-click a skill row -> Add to screen** puts a small box for that skill on the screen until you log out; right-click the box to remove it. Pinned boxes can be snapped like any other): session timer, XP gained, XP/hour, levels gained, and per skill: level, session XP, XP/hour, XP to next level and progress bar. Choose tracked skills in ⚙, reset the session, and turn on a small draggable floating overlay.
* **Discord Notifier** (0.39.0, off by default; switch on in the Plugins manager, then open ⚙): sends a Discord webhook message when something happens, like RuneLite's Dink. Settings: **Primary webhook URL** at the top; a group **Webhook URL per category** (empty = use the primary); then one group per category: Collection log, Achievements, Pets, Levels, Loot, Death, Slayer, Quests, Adventurers' Guild (job completions: filter by daily / weekly / monthly; placeholders `{period}`, `{job}`, `{marks}`, `{fame}`, `{streak}`). Every category has **Enable** and **Custom notification message** (placeholders such as `{player}`, `{item}`, `{level}`, `{skill}`, `{pet}`, `{monster}`, `{qty}`, `{value}`, `{count}`, `{streak}`, `{achievement}`, `{quest}`), plus its own filters (Loot: minimum value and whether Gold/Marks count; Levels: minimum level and every 5/10/99; Pets: all/skilling/monster; Death: include place; Slayer: every Nth streak; Collection log: ignore currency). **Advanced (Discord embed)**: send as embed or plain text, bot name and avatar, text above the embed (e.g. @here), embed colour as hex (empty = the category colour), title, **Hiscore logo as thumbnail** and **Hiscore logo in the footer** (the logo is attached to the message, so no website address is needed), large image URL, author + icon, footer text, timestamp, detail fields. The panel has a **Send test** button and a log of the last sends. From 0.40.4: the embed thumbnail is the item picture (Collection log, Loot) or the skill icon (Levels); the Hiscore logo is only the footer icon. 0.40.7: Pets send a picture of the pet; Death, Slayer, Quests and Guild have their own small icons. 
  * Only real `discord.com` / `discordapp.com` webhook URLs are accepted. URLs are saved in this browser only (plugin settings), shown masked, and never sent to the game server. Mentions are blocked unless you type text above the embed. Messages are sent one at a time (about 1 a second) and wait when Discord says "slow down".
  * Collection log: the game has no collection log screen, so the plugin remembers which items it has seen in your pack and bag and notifies on the first time. Quests: there are no quests yet; the category is ready for a `quest {to,id,name}` event.
  * New settings types available to all plugins: `text`, `textarea`, `number` (`min`,`max`), `group` (collapsible, holds `settings`); `secret:true` masks a box.
  * New server events: `guildJob {to, period, name, kind, need, marks, rep, streak, rank}`, `slayerDone {to, monster, name, count, gold, points, streak}`.
* **The floating boxes, and what each one is** (0.40.3): **All skills box** (Skills XP plugin: one list of every skill you gained XP in, with XP/hour). **Current skill box** (Infoboxes plugin: ONE skill, the one you are training right now, with items made, actions to level and ticks to the next action). **<Skill> box** (right-click a skill in Skills XP -> Add to screen: the very same design as the current skill box, but kept on screen for that skill until you log out; while a skill is pinned the current skill box skips it). **Slayer box**, **Guild jobs box**.
* **Infoboxes** (0.40.0, off by default): three floating boxes you can drag anywhere (positions are remembered), each switched on in ⚙. **Skill box**: appears while you train a skill; shows items gathered/made, XP gained, XP per hour, actions until the next level, and the ticks (or seconds) until the current action finishes (gathering and crafting such as cooking, smithing, fletching) plus items left to make. **Slayer box**: monster, starting amount, amount left. **Adventurers' Guild box**: daily / weekly / monthly tabs with each job's progress and time left; the plugin panel shows the same tabs. Server additions: events `gathered`/`crafted` `{to, skill, item, qty}`, `me.tk` `{k, left, of, n, skill}` (ticks to the next action), message `guildInfo` (ask) / `guildInfo {...advView}` (reply). 0.40.6: the **Action timer box** (ticks until cooking, smithing, chopping... finishes) is its own box, switched on in the Infoboxes settings.
  * Framework: `overlay` may now be a list of boxes `[{id, setting, render}]`.
  * The plugin icon column is at the far right edge of the screen (full height, Plugins manager at the bottom). **Panels open in a dock to its left and push the whole game view over** (like RuneLite); `⤢` makes the dock wider. Panels no longer float. The 🔌 button in the bottom-right corner of the minimap box hides / shows the icon column and the dock. Only one panel is open in the dock at a time, and panel headers have no collapse button.
* **Snapboxes** (0.40.0, reworked 0.40.2; on by default): invisible boxes that appear only while you **hold Alt**. They float too: Alt + drag a box by its edge to move it anywhere. While holding Alt, drag a floating info box (Skill, Slayer, Guild, a pinned skill...) onto a snap box and it appears there from then on; drag it out (Alt held) and drop it elsewhere to set it free. In the plugin panel: **add / remove** snap boxes, choose for EACH box whether it stacks its boxes **vertically or horizontally**, and pick "Free floating / Snap box N" for every floating box.

## Wire format (stable on purpose)
Client → server: `bag {dir:'in'|'out', slot, qty?|all?}`, `lookup {name}`, `lookupSearch {q}`, `privacy {profile:boolean}`.
Server → client: `lookup {q, found, hidden?, profile}`, `lookupNames {q, names:[{name,online}]}`, and `me.lootbag {slots, items, history, deposited}` inside ticks.
`profile` = `{name, online, lastSeen, combat, totalLevel, totalXp, skills[{id,name,xp,level}], look, equip, slayer, achievements{done,total,list}, quests{done,total,list}, guild}`. `quests` and `guild` are present but empty until those systems exist, so adding them later will not change the format or the plugin.

## Later: Supabase, backend, Android
* **Plugin settings** go through one adapter, `{ load(user), save(user, state) }` (`localStore` today). A Supabase adapter only has to read/write one JSON row per player; pass it as the third argument to `Plugins.start`. Nothing else changes.
* **Player directory**: the server gets players through `directory = { get(name), search(prefix, limit) }` (file saves today, see `server.js`). A database implementation of those two functions makes Lookup work for offline players on the new backend.
* **Lootbag + privacy** are part of the character save (`lootbag`, `privacy`), so they travel with the character to the database.
* **Android**: plugins are plain DOM + the same websocket messages, so the same files run in a WebView. The sidebar is a fixed-width column; on a phone, make `#plugbar` a bottom/side drawer in CSS only (panel code does not change).

## Honest limits
Quests and guilds do not exist yet (shown as placeholders). Achievements are computed from skill levels/slayer stats rather than tracked events. Rarity is derived from item value. XP/hour is session-average. Admin XP edits do not count as session XP (only real gains do). Tested in headless Chrome with 2 clients, not with real concurrent users.

## 0.13.1 changes
* **Lootbag → Kill tracker tab:** the server sends the killer a `lootdrop {monster, drops[{id,qty}]}` event on every kill (what dropped, picked up or not). The plugin keeps kills and loot per monster, shows loot value, and lets you **Hide** items (e.g. bones) so they leave the list and the value; hidden items can be shown again. Saved per player; "Reset tracker" asks twice.
* **Skills XP:** a skill is listed only after it has made gains; setting "Hide skills that are level 99".
* XP above the head: all skills gained in the same tick are one line.
* Crafting/cooking uses the first matching item in the pack, not the last. Staff is held upright at half mast (0.13.2).

## 0.13.3
* Lootbag is the tracker only (Bag section removed, "Put in lootbag" menu entry removed). Monsters collapse individually or all at once.
* ⤢ Expand now widens the window and removes the height cap so it fits all its content (the panel column scrolls if the screen is too short).

## 0.13.4
* Lootbag renamed **Loot Tracker** (plugin id stays `lootbag` so saved data and settings carry over).
* **Alt + drag** a panel to move it anywhere; it is remembered. **Alt + double-click** puts it back in the sidebar column.
* The browser's own right-click menu is blocked everywhere except text boxes (so paste still works). Only the game's menus open.

## 0.15.0 (not plugin-related)
* Admin and Config moved out of the tab bar into two icons beside the minimap (Admin only for staff; click again returns to the Pack).
* Staff is held upright in the middle with a slight tilt; bows are held at the middle of their curve (string toward the archer).
* Tools show in the hand while used: hatchet, pickaxe, net, rod, and the tinderbox while lighting a fire (the server sends `hold` in each player's view).
