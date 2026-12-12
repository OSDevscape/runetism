"""The JS edits of the UI layer. Each edit: (name, kind, anchor, new). Presentation only: the same server messages, the same state
(S.shopQty, S.itemPanel, S.questShow), the same click targets (#shopQuests, [data-sd/su/sm/ss], #qGo, #qShop).
 kind 'insert_before' / 'replace' : anchor must occur exactly once in client.js, or apply.py stops and changes nothing.
 kind 'function'                  : replaces the text from the anchor up to (not including) the end marker given as new[0]."""

RENDER_INV = ("replace", "p.innerHTML = '<div class=\"grid\" id=\"ig\"></div>';",
 "p.innerHTML = `<div class=\"phead\"><span>Pack</span><em>${S.me.inv.filter(Boolean).length} / ${S.info.inventorySlots}</em></div><div class=\"grid\" id=\"ig\"></div>`;")

OPEN_SHOP = ("replace", "function openShop() { S.shopOpen = true; ", "function openShop() { S.shopOpen = true; S.shopTab = null; S.shopBuyQty = 1; ")

ITEM_PANEL = ("replace", "const m = $('itemModal'), ip = S.itemPanel; if (!ip || !S.info) { m.style.display = 'none'; return; }",
 "const m = $('itemModal'), ip = S.itemPanel; if (!ip || !S.info) { m.style.display = 'none'; return; }\n  if (ip.ctx === 'shop' && S.shopOpen) { m.style.display = 'none'; return; } // the shop shows this detail inside its own window (renderShop)")

QUEST_START = "function renderQuest() {"
QUEST_END = "function openShop()"
QUEST_NEW = r'''function renderQuest() {
  const views = S.me.quests; if (!views) return; const cfgs = questCfgs(), q = views.find((v) => v.id === S.questShow) || questNow() || views[views.length - 1], cfg = cfgs.find((c) => c.id === q.id), body = $('questBody'), met = new Set(q.met);
  const steps = cfg.kind === 'story' ? cfg.stages.map((x) => ({ id: x.id, text: x.text })) : cfg.kind === 'bring' ? cfg.steps.map((x) => ({ id: x.npc, text: x.text })) : cfg.npcs.map((id) => { const n = S.info.npcs.find((x) => x.id === id); return { id, text: 'Meet ' + (n ? n.name : id) }; });
  const list = steps.map((x) => `<li class="${met.has(x.id) ? 'done' : ''}"><span class="cb"></span>${esc(x.text)}</li>`).join('');
  const pre = cfg.requires && cfgs.find((c) => c.id === cfg.requires);
  const story = cfg.kind === 'story', state = q.locked ? 'Locked' : q.state === 0 ? 'Not started' : q.state === 1 ? (q.ready ? 'Ready: tell Marla' : 'In progress') : 'Complete';
  const say = q.locked ? `Finish the quest ${pre ? pre.name : 'before this one'} first.` : q.state === 0 ? (story ? 'Talk to ' + cfg.giver.split(' ')[0] + ' to begin.' : cfg.intro) : q.state === 1 ? (story ? 'Now: ' + q.step : q.ready ? cfg.ready : cfg.busy) : cfg.done;
  // reward line -> one card per part: "All shops open, 500 Gold, 2 Quest points"
  const rw = cfg.reward.replace('{gold}', cfg.gold).replace('{points}', cfg.points).split(/,\s*(?:and\s+)?/).filter(Boolean).map((t) => { const k = /gold/i.test(t) ? 'coin' : /quest point/i.test(t) ? 'qp' : 'star'; return `<div class="rw"><span class="rwi ${k}">${k === 'qp' ? (t.match(/\d+/) || [''])[0] : ''}</span><span>${esc(t)}</span></div>`; }).join('');
  const go = q.locked || story ? '' : q.state === 0 ? '<button class="btn primary" id="qGo">Start quest</button>' : q.ready ? '<button class="btn primary" id="qGo">Finish quest</button>' : '';
  body.innerHTML = `<h3>${esc(cfg.name)}</h3><div class="qgiver"><div class="who"><b>${esc(cfg.giver)}</b></div><div class="chips"><em>${esc(cfg.difficulty)}</em><em>${esc(cfg.length)}</em><em class="st">${state}</em></div></div>
    <p class="qsay">${esc(say)}</p>
    <h4>${esc(cfg.listTitle)} <small>(${q.met.length} / ${q.total})</small></h4><ul class="qcheck">${list}</ul>
    <div class="mutep qrtitle">Reward</div><div class="qrewards">${rw}</div>
    <div class="qactions"><button class="btn" id="qLater">${go ? 'Later' : 'Close'}</button>${views[0].state === 2 ? '<button class="btn" id="qShop">Open shop</button>' : ''}${go}</div>`;
  if ($('qGo')) $('qGo').onclick = () => send({ type: q.state === 0 ? 'questStart' : 'questFinish', id: q.id });
  if ($('qShop')) $('qShop').onclick = () => { $('questModal').style.display = 'none'; send({ type: 'shopNow' }); };
  $('qLater').onclick = () => { $('questModal').style.display = 'none'; };
}
'''

SHOP_START = "function renderShop() {"
SHOP_END = "// ---- storage chest UI ----"
SHOP_NEW = r'''function renderShop() {
  if (!S.shopOpen) return;
  const stock = S.info.shop.stock, q0 = questNow(), defs = S.info.defs.items;
  S.shopTab = S.shopTab || (stock.length ? 'buy' : 'sell'); S.shopQty = S.shopQty || {}; S.shopBuyQty = S.shopBuyQty || 1;
  // what Marla will buy from your pack: one entry per kind of item
  const own = new Map(); S.me.inv.forEach((s, i) => { if (s && s.id !== 'gold' && s.id !== 'marks' && !isLocked(i)) own.set(s.id, (own.get(s.id) || 0) + s.qty); });
  const own2 = (id) => own.get(id) || 1;
  const card = (id, sel, price, tag) => `<div class="gcard ${sel ? 'sel' : ''}" data-gc="${id}" title="${esc(defs[id].name)}"><span class="ico" style="background-image:url(${iconUrl(id)})"></span><b>${esc(defs[id].name)}</b><span class="price"><i class="coin"></i>${price.toLocaleString('en-US')}</span>${tag ? `<i class="q">${tag}</i>` : ''}</div>`;
  const facts = (rows) => `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const head = (id) => { const d = defs[id]; const st = itemStatLines(id).filter((l) => !l.startsWith('Requires ')); return `<span class="ico big" style="background-image:url(${iconUrl(id)})"></span><h4>${esc(d.name)}</h4><p>${esc(d.examine)}</p>${st.length ? `<p class="st">${st.join('<br>')}</p>` : ''}`; };
  let cards = '', detail = '';
  if (S.shopTab === 'buy') {
    const sel = S.itemPanel && S.itemPanel.ctx === 'shop' && stock.includes(S.itemPanel.id) ? S.itemPanel.id : stock[0];
    if (sel) {
      if (S.shopBuyFor !== sel) { S.shopBuyFor = sel; S.shopBuyQty = 1; }
      S.itemPanel = { id: sel, ctx: 'shop', key: '' };
      const o = panelOffer(S.itemPanel), n = o.multi ? Math.max(1, Math.min(28, S.shopBuyQty)) : 1, maxN = o.multi ? Math.max(1, Math.min(28, Math.floor(o.have / o.cost))) : 1;
      cards = stock.map((id) => card(id, id === sel, buyCost(defs[id]), invCount(id) > 0 ? invCount(id) : '')).join('');
      detail = `${head(sel)}${facts([['Price', `<i class="coin"></i>${o.cost.toLocaleString('en-US')}`], ['You own', invCount(sel)], ['Sells back', `<i class="coin"></i>${sellPrice(defs[sel])}`]])}
        <div class="qty"><button class="btn" data-bd ${n <= 1 ? 'disabled' : ''}>−</button><b class="sq">${n}</b><button class="btn" data-bu ${n >= maxN ? 'disabled' : ''}>+</button><button class="btn" data-bm ${n >= maxN ? 'disabled' : ''}>All</button></div>
        <button class="btn primary wide" data-bb ${o.have >= o.cost * n ? '' : 'disabled'}>Buy for ${(o.cost * n).toLocaleString('en-US')}</button>`;
      S.shopBuyMax = maxN;
    } else { cards = '<div class="mutep gempty">I have nothing for sale right now. The helpers around town sell tools, staffs and runes. I still buy things from you!</div>'; detail = '<div class="mutep">Nothing to show.</div>'; }
  } else {
    const ids = [...own.keys()], sel = own.has(S.shopSel) ? S.shopSel : ids[0];
    if (sel) {
      const have = own.get(sel), q = Math.max(1, Math.min(have, S.shopQty[sel] || 1)), each = sellPrice(defs[sel]);
      cards = ids.map((id) => card(id, id === sel, sellPrice(defs[id]), own.get(id) > 1 ? own.get(id) : '')).join('');
      detail = `${head(sel)}${facts([['Sells for', `<i class="coin"></i>${each} each`], ['You own', have], ['Total', `<i class="coin"></i>${each * q}`]])}
        <div class="qty"><button class="btn" data-sd="${sel}" ${q <= 1 ? 'disabled' : ''}>−</button><b class="sq">${q}</b><button class="btn" data-su="${sel}" ${q >= have ? 'disabled' : ''}>+</button><button class="btn" data-sm="${sel}" ${q >= have ? 'disabled' : ''}>All</button></div>
        <button class="btn primary wide" data-ss="${sel}">Sell for ${each * q}</button>`;
    } else { cards = '<div class="mutep gempty">Nothing in your pack that I can buy.</div>'; detail = '<div class="mutep">Nothing to show.</div>'; }
  }
  $('shopBody').innerHTML = `<h3><span>${esc(S.info.shop.name)}'s Goods</span><span class="purse"><i class="coin"></i>${invCount('gold').toLocaleString('en-US')} gold</span></h3>
    <div class="stabs"><button data-st="buy" class="${S.shopTab === 'buy' ? 'on' : ''}">Buy</button><button data-st="sell" class="${S.shopTab === 'sell' ? 'on' : ''}">Sell</button><button id="shopQuests">Quests${q0 && !q0.locked && q0.state === 0 ? '<i class="dot"></i>' : ''}</button></div>
    <div class="mutep sbnote">I pay 60% of an item's value. Pick an item, then an amount.</div>
    <div class="sbody"><div class="goods">${cards}</div><div class="detail">${detail}</div></div>`;
  const B = $('shopBody'), setQ = (id, n) => { S.shopQty[id] = Math.max(1, Math.min(own2(id), n)); renderShop(); };
  B.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { S.shopTab = b.dataset.st; S.itemPanel = null; renderShop(); }));
  B.querySelectorAll('[data-gc]').forEach((el) => (el.onclick = () => { if (S.shopTab === 'buy') S.itemPanel = { id: el.dataset.gc, ctx: 'shop', key: '' }; else S.shopSel = el.dataset.gc; renderShop(); }));
  B.querySelectorAll('[data-sd]').forEach((b) => b.onclick = () => setQ(b.dataset.sd, (S.shopQty[b.dataset.sd] || 1) - 1));
  B.querySelectorAll('[data-su]').forEach((b) => b.onclick = () => setQ(b.dataset.su, (S.shopQty[b.dataset.su] || 1) + 1));
  B.querySelectorAll('[data-sm]').forEach((b) => b.onclick = () => setQ(b.dataset.sm, own2(b.dataset.sm)));
  B.querySelectorAll('[data-ss]').forEach((b) => b.onclick = () => { const id = b.dataset.ss; send({ type: 'shopSellItem', item: id, qty: Math.max(1, Math.min(own2(id), S.shopQty[id] || 1)) }); S.shopQty[id] = 1; });
  B.querySelectorAll('[data-bd]').forEach((b) => b.onclick = () => { S.shopBuyQty = Math.max(1, S.shopBuyQty - 1); renderShop(); });
  B.querySelectorAll('[data-bu]').forEach((b) => b.onclick = () => { S.shopBuyQty = Math.min(S.shopBuyMax, S.shopBuyQty + 1); renderShop(); });
  B.querySelectorAll('[data-bm]').forEach((b) => b.onclick = () => { S.shopBuyQty = S.shopBuyMax; renderShop(); });
  B.querySelectorAll('[data-bb]').forEach((b) => b.onclick = () => { const o = panelOffer(S.itemPanel); if (o) send(o.send(Math.max(1, Math.min(S.shopBuyMax, S.shopBuyQty)))); });
}
'''

# round 9: the HP / RUN orbs fill through a CSS variable (--f) instead of an inline gradient, so the theme can draw glossy orbs
ORB_HP = ("replace", "$('hpOrb').style.background = `linear-gradient(to top, #c0392b ${hp}%, #2b100d ${hp}%)`;", "$('hpOrb').style.setProperty('--f', hp + '%');")
ORB_EN = ("replace", "$('enOrb').style.background = `linear-gradient(to top, ${m.run ? '#e0a526' : '#8a8f98'} ${m.energy}%, #2a2410 ${m.energy}%)`;",
 "$('enOrb').style.setProperty('--f', Math.max(0, Math.min(100, m.energy)) + '%'); $('enOrb').classList.toggle('off', !m.run);")

# round 9: skills header (Total level / Combat, same formula as the server's combatLevel) above the grid
SK_HEAD = ("replace", "$('panel').innerHTML = `<div id=\"skg\">${h}</div>` + `<div class=\"mutep\">Total level ${total} · Total XP ${Math.floor(txp).toLocaleString()}</div>` + petH;",
 "const cmb = Math.floor((lvl('guard') + lvl('vigor') + Math.max(lvl('blade') + lvl('might'), lvl('ranged') + lvl('might'), lvl('magic') + lvl('prayer'))) / 4);\n  $('panel').innerHTML = `<div class=\"phead skhead\"><span>Skills</span><em>Total level ${total} · Combat ${cmb}</em></div><div id=\"skg\">${h}</div>` + `<div class=\"mutep\">Total XP ${Math.floor(txp).toLocaleString()}</div>` + petH;")

EDITS = [
  ("renderInv: 'Pack n / 28' header", *RENDER_INV),
  ("openShop: reset tab and buy quantity", *OPEN_SHOP),
  ("renderItemPanel: the shop shows its detail inline", *ITEM_PANEL),
  ("renderQuest: giver chips, two-column checklist, reward cards, Later", "function", QUEST_START, (QUEST_END, QUEST_NEW)),
  ("HUD: HP orb fills via --f", *ORB_HP),
  ("HUD: RUN orb fills via --f, grey when walking", *ORB_EN),
  ("renderSkills: header with total and combat level", *SK_HEAD),
  ("renderShop: tabs, item-card grid, detail pane", "function", SHOP_START, (SHOP_END, SHOP_NEW)),
]
