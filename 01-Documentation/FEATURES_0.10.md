# Build 0.10.0 — Level-up fireworks and "what's new" window

- **Fireworks:** every level-up shoots rockets and bursts around your character. Other players nearby see it too.
- **Level 99:** a much bigger, longer show, plus a large gold **99** with the skill name under it floating over your head for about 6 seconds.
- **Flashing:** if a level unlocks something new (things to make, wear, cook, mine, chop, catch, grow, cast, burn, or an altar), the **Skills tab** and that **skill row** flash. They keep flashing until you click the skill (the flash is remembered if you reload).
- **Popup:** clicking the skill shows what is newly available at the levels you gained, with a **Show everything** button listing all you can do now and what comes next (dimmed, with the level needed). Clicking any skill (flashing or not) opens the full list.
- Computed in the client from game data, so new content shows up automatically.
- Honest limits: fireworks art is simple particles; skills with no unlock content (Might, Vigor, Slayer) never flash.
- Tests: `skills17.test.js` (events), `08-Quality_Assurance/levelup_ui_test.py` (flash, popup, 99 banner, no page errors).
