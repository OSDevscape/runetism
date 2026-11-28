// Tools are equipped like weapons now: put one in the main hand (finding it in the pack, or making one).
export function wield(game, p, id) {
  let i = p.inv.findIndex((s) => s && s.id === id);
  if (i < 0) { game.giveItem(p, id, 1); i = p.inv.findIndex((s) => s && s.id === id); }
  game.handle(p, { type: 'equip', slot: i });
}
// Start a craft with the right tool in hand (the cheapest tool of the kind the recipe needs).
export function craftH(game, p, recipe, count = 1) {
  const t = game.data.recipes[recipe].tool;
  if (t) { const id = Object.values(game.data.items).filter((i) => i.tool === t).sort((a, b) => (a.tier || 0) - (b.tier || 0))[0].id; wield(game, p, id); }
  game.handle(p, { type: 'craft', recipe, count });
}
