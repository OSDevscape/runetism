# Build 0.6.0: Leprechauns and the Slayer Master

## Bug fix
Farm plot popup (and every other popup) now closes with its X. Escape closes all popups too.

## Tool-keeper NPCs (shop + storage, one per gathering skill)
Click an NPC to open a window with a **Shop** tab (buy their stock; sell what they buy from your pack at 60 %) and a **Storage** tab. Storage is per player and holds tools (and seeds for the farmer). **Stored tools are used automatically** (plant/water/fish/mine/chop without carrying them), and **seeds are planted straight from storage**. Storage never drops on death.

| NPC | Where | Sells | Stores | Buys |
|---|---|---|---|---|
| Fergus the Farming **Leprechaun** | beside the farm plots | trowel, watering can, 5 seeds | tools + seeds | tools, seeds, crops |
| Cletus the Fishing **Hillbilly** | north shore of the lake | small net, fine-mesh net, rod | nets + rod | nets, rod, raw fish |
| Brokk the Mining **Dwarf** | below the mine | bronze pickaxe | pickaxes | pickaxes, ores |
| Elowen the Woodcutting **Elf** | edge of Thornwick Wood | bronze hatchet | hatchets | hatchets, logs |

Marla (general store) now sells only the hammer and tinderbox, and still buys anything. Data: `config.json -> npcs`.

## Slayer Master (Vex, outside the Drowned Cellars)
- New **Slayer** skill. Ask for a task: a number of skitters, boars, gnawers or ashbone walkers, gated by combat level (Hollow Warden is never assigned).
- Kills on task train Slayer. Finishing pays **Marks** and **Slayer Points**; every 10th task in a row pays x5 points.
- Cancel a task for 20 points (breaks the streak). Points also buy a Slayer ration (heals 25, 10 points).
- Data: `slayer.json`. Admin: `/slayerpoints`, `/canceltask`.
