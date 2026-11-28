# Build 0.8.0 — Helper guides (made for a young reader)

Every helper NPC now teaches the skills they know. The **first time** you talk to a helper, their guide opens by itself.
Talk to them again and click **📖 Guide** to read it any time.

| Helper | Where | Teaches |
|---|---|---|
| Elowen (Elf) | trees, west of town | Woodcutting, Firemaking, Fletching |
| Brokk (Dwarf) | hills, east | Mining, Smithing, Runecrafting |
| Fergus (Leprechaun) | farm, north of town | Farming, Crafting, Cosmic runes and enchanting |
| Cletus (Hillbilly) | lake, south-west | Fishing, Cooking |
| Vex (Slayer Master) | dungeon, south-east | Slayer jobs, fighting with a sword, a bow and magic, staying safe |

## Made easy to read
- One short idea per page (max 18 words, sentences of 14 words or less, mostly short words). A test checks this for every guide line and every NPC greeting, so new text can't slip in too hard.
- Item names in `[brackets]` show as small **picture icons** in the text, so he can match pictures to words.
- **🔊 Read to me** reads the page aloud using the browser's built-in voice. Pages and chapter names are big text. Back / Next buttons, "Page 3 of 8", and a chapter picker.
- NPC chat lines (Slayer jobs, "Walk closer to Vex", etc.) were rewritten in simple words too.
- New players get a short "where are the five helpers" message in chat.

## For editing
Guide text lives in `06-Game_Data/guides.json` (per NPC: `intro`, `chapters[]` with `title`, `icon`, `pages[]`). Data loading fails if an NPC has no guide or an icon token is not a real item.

## Notes
- The Cosmic altar needs Runecrafting 27, so Fergus's Cosmic runes chapter is a long-term goal; the guide says so.
- Read to me uses the device's own voice; quality varies by device. On Android/APK later it can use the native text-to-speech.
