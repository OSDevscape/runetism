# Runetism 0.27.0 — Chaos and Wrath, and a cleaner Underworld

## Underworld layout (layer 2)
- **The centre 64×64 square is only the Rune Hub** (grey on the map). Nothing else is in it.
- **Eight altar rooms** are 31×31 squares around the map, one per altar, coloured by rune:
  corners = Air, Water, Earth, Fire; middle ring = Nature, Cosmic, Chaos, Wrath.
- **No stairs, ropes or gateways lead into a room.** Path: Zephyr's portal in town → Rune Hub → one portal per room → one portal back to the hub.
- The dungeon is now **52 maze floors** (the 8 room squares are no longer floors). Floors are numbered 1–52 in a spiral; stairs only join floors, and floor 1 to the cellar.
- Map colours (world map, minimap, website Maps page): Air #9CD3F5, Water #2F6FD0, Earth #7A4B1E, Fire #C8261E, Nature #2E7D32, Cosmic #6A2FC0, Chaos #F2C811, Wrath #E8661A, Hub #E6E6E6.

## New runes
| Rune | Altar level | Altar XP | Staff (never runs out) |
|---|---|---|---|
| Chaos (yellow, mid) | 45 | 9 | Chaos staff, Magic 46 |
| Wrath (orange, high) | 75 | 11 | Wrath staff, Magic 76 |

Zephyr buys and sells both runes and staffs.

## New spells (combat)
Chaos Burst 46, Chaos Blast 56, Chaos Wave 66; Wrath Bolt 76, Wrath Blast 84, Wrath Wave 91, Wrath Storm 98 (max hits 31–71).

## Data / tools
`12-Tools_and_Automation/gen_chaos_0_27.py` (run after gen_layers_0_26.py). `gen_layers_0_26.py` now builds 52 floors and no chambers.
