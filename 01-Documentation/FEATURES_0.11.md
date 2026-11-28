# Build 0.11.0 — Tile grid and facing

- **Tile grid:** a faint grid is drawn on the ground around your character (walkable tiles only). Every square is one step, just like the game logic.
- **Hover square:** the square under your mouse gets a yellow outline. Click it and you walk to exactly that square (the yellow X marks it).
- **Facing:** while you attack, chop, mine, fish, cook or craft, your character turns to face the monster, tree, rock, water, range or anvil. Other players see it too (server sends `face` in the player view).
- **Setting:** Config tab → "Show tile grid" turns the grid and hover square off.
- Tests: `npcs.test.js` (face target), `08-Quality_Assurance/grid_face_ui_test.py` (hover tile, walks to a tree and checks the character faces it within 0.01 rad).
- Limits: crafting faces the nearest matching station; lighting a fire does not turn to a target yet.
