# How to play the prototype (M1 vertical slice)

Requires only **Node.js 20+** and a modern browser (Chrome/Edge/Firefox with WebGL). **Windows: double-click `05-Launcher\Install-Runetism.bat`** (see 05-Launcher/README.md); the steps below are the manual way.

```
cd 03-Game_Servers/proto-server
npm install
npm start            # http://localhost:8080  (PORT=9000 npm start to change)
```
Open http://localhost:8080, click **Create account**, play. Open a second tab/browser/computer
(`http://<your-ip>:8080`) with another account for multiplayer. Progress saves to `03-Game_Servers/proto-server/saves/`.

## The loop
1. **Mine** copper + tin rocks (Cinderpick Hills, NE) -> **smelt** at the furnace in town -> **smith** at the anvil (needs hammer, in your pack).
2. **Equip** gear (left-click in pack). Requirements are enforced by the server.
3. **Fight**: Marsh Skitter (lake, SW) -> Thornhide Boar (Thornwick Wood, NW) -> Cellar Gnawer / Ashbone Walker (Drowned Cellars, SE) -> **Hollow Warden** (deepest room; rare *Warden's Edge*).
4. **Chop** trees, **net** fish, eat food to heal, **sell** loot to Marla (the shop) for Marks, buy tools.
5. Dying drops everything except your 3 most valuable stacks; you respawn in town.

## Controls
Left-click: move/interact · Right-click: menu · Right-drag or arrow keys: rotate/tilt camera · Wheel: zoom · WASD: walk (rebindable in Config) · Enter: chat · Esc: cancel.

## Tests
```
cd 03-Game_Servers/proto-server && npm test     # 26 server tests incl. network bot playthrough
python3 08-Quality_Assurance/client_smoke.py http://localhost:8080 /tmp/shots   # headless-Chrome client test (needs playwright + chrome)
```

## Which build am I running?
The build number shows on the login screen and in the bottom-right corner in game (currently **0.3.2**).
If you see an older number (or none), you are running an old download or a cached copy: delete the old folder, unzip the newest zip, restart `npm start`, and hard-refresh the page (Ctrl+F5).

## Admin
Create the account **Bender** from the computer running the server. See 01-Documentation/ADMIN.md.
