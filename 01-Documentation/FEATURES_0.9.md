# Build 0.9.0 — Character creator and Poppy the Stylist

## New characters
After **Create account**, a "Make your hero" screen opens before the world is shown. There is a turning 3D preview and 7 tabs:

| Tab | Options |
|---|---|
| Hair style | 11 (Short, Buzz cut, Long, Ponytail, Spiky, Bun, Mohawk, Bald, Pigtails, Curly, Bob) |
| Hair colour | 20 |
| Eyes | 12 |
| Skin | 14 |
| Shirt | 24 |
| Pants | 18 |
| Shoes | 16 |

"🎲 Surprise me" picks everything at random. Drag the preview to turn it. "Start playing!" saves it. If you close the page before finishing, the screen comes back next login.

## Changing your look later
**Poppy the Stylist** stands in the town square (north-east of the plaza). First talk shows her short guide; **🎨 Change my look** opens the same screen with Save / Cancel. You must be next to her to save.
Characters made before 0.9.0 keep the colours they had and are not forced through the creator — visit Poppy any time.

## Notes
- Everyone sees your look (hair, eyes, skin, clothes, shoes). Armour still replaces the shirt/pants colours it covers; helmets hide hair.
- A look is saved as palette numbers only (never raw colours). The server rejects out-of-range or malformed looks.
- Palettes live in `06-Game_Data/appearance.json`; add a colour or style name there to add an option (new hair styles also need a drawing in `art.js`).
