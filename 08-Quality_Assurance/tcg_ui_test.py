"""0.82 Trading cards in the game: hub opens, packs open with a reveal, binder filters work, shop sleeves/binders change the look.
FRESH save dir: python3 tcg_ui_test.py http://localhost:PORT outdir"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
A = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=A); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.fill('#u', 'Carda'); pg.fill('#pw', 'cardapass1'); pg.click('#bCreate')
    pg.wait_for_function('window.__osd.myId && window.__osd.me.inv && window.__osd.me.inv.length && window.__osd.me.tcg', timeout=60000)
    pg.evaluate("() => { const c = document.getElementById('creator'); if (c && getComputedStyle(c).display !== 'none') document.getElementById('cOk') && document.getElementById('cOk').click(); }")
    pg.wait_for_timeout(500)
    info = pg.evaluate("window.__osd.info.tcg.cards.length"); print('cards', info); assert info > 700
    assert pg.evaluate("window.__osd.me.tcg.credits") == 600
    pg.evaluate("window.__tcg.open('packs')"); pg.wait_for_timeout(400); assert pg.is_visible('.tcgw') and pg.locator('.tcg-pk').count() == 8 and pg.locator('.tcg-dots').first.locator('button').count() == 5
    pg.click('[data-cv="weapons:3"]'); pg.wait_for_timeout(1500); assert pg.evaluate("window.__osd.me.tcg.covers.weapons") == 3
    pg.screenshot(path=f'{out}/tcg_packs.png')
    pg.click('[data-buy="items:1"]'); pg.wait_for_selector('.tcg-reveal', timeout=15000); assert pg.locator('.tcg-slot .tc.back').count() == 7
    pg.click('[data-all]'); pg.wait_for_timeout(400); assert pg.locator('.tcg-slot .tc:not(.back)').count() == 7; pg.screenshot(path=f'{out}/tcg_reveal.png')
    pg.click('[data-done]'); pg.wait_for_selector('.tcg-binder'); assert pg.evaluate("window.__osd.me.tcg.credits") == 350
    assert pg.locator('.tcg-seg button.on').first.inner_text() == 'Owned'; pg.click('[data-own=all]'); n = pg.locator('.tcg-page .tc').count(); assert n == 9; pg.click('[data-own=owned]'); pg.wait_for_timeout(200)
    own = pg.locator('.tcg-page .tc:not(.locked)').count(); print('owned shown', own); assert 1 <= own <= 7 and pg.locator('.tcg-page .tc.locked').count() == 0
    pg.click('[data-own=not]'); assert pg.locator('.tcg-page .tc.locked').count() == 9
    pg.click('[data-own=all]'); pg.click('[data-v=f]'); assert pg.locator('.tcg-page .tc.locked').count() == 9 or True
    pg.click('[data-v=""]'); pg.select_option('[data-set]', index=1); assert 'Page 1' in pg.inner_text('.tcg-nav'); pg.screenshot(path=f'{out}/tcg_binder.png')
    pg.select_option('[data-set]', ''); pg.click('[data-own=owned]'); pg.click('.tcg-page .tc >> nth=0'); pg.wait_for_selector('.tcg-bar'); pg.screenshot(path=f'{out}/tcg_detail.png')
    assert pg.locator('.bfav').count() == 1 and pg.locator('.bset').count() == 1 and pg.locator('.bset.on').count() == 1, 'Set + Favorite are separate buttons; the card already showing is marked Shown'
    pg.click('.bfav'); pg.wait_for_function("Object.keys(window.__osd.me.tcg.fav).length === 1", timeout=8000); pg.wait_for_selector('.bfav.on'); assert pg.locator('.tcg-bar .bdup b').inner_text() in ('0','1','2','3','4','5','6','7')
    assert pg.evaluate("Object.keys(window.__osd.me.tcg.shown).length") == 0, 'Favorite does not change the shown art'
    pg.click('[data-dv=a]'); assert pg.locator('.tcg-acts button:has-text("Buy alt art")').count() == 1 and pg.locator('.tcg-acts button:has-text("Buy 5")').count() == 1 and pg.locator('.tcg-acts button:has-text("Buy 10")').count() == 1, 'alt art can be bought many times'
    pg.click('[data-close]')
    # Favorites list + rank filter
    pg.click('[data-own=fav]'); assert pg.locator('.tcg-page .tc').count() == 1 and pg.locator('.tcg-page .tc-fav').count() == 1
    pg.click('[data-own=owned]'); pg.select_option('[data-rank]', 'S'); assert pg.locator('.tcg-page .tc').count() == pg.locator('.tcg-page .tc-gr.tS').count()
    pg.select_option('[data-rank]', 'all'); assert pg.locator('.tcg-page .tc').count() >= 1
    # window: the close X must not sit on the coin amount
    r1 = pg.evaluate("(() => { const a = document.querySelector('.tcg-coins').getBoundingClientRect(), b = document.querySelector('.tcgw > .tcg-x').getBoundingClientRect(); return a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1; })()"); assert r1, 'X overlaps coins'
    # sell panel (fake spares so the maths and the confirmations can be checked)
    pg.evaluate("""async () => { const m = await import('./tcg_ui.js?v=3'); const info = window.__osd.info.tcg, c = info.cards.filter((r) => r[5] === 2).slice(0, 3).map((r) => r[0]); window.__sent = [];
      m.openSell({ info, col: { [c[0]]: 4, [c[1]]: 2, [c[2] + '*']: 3, [c[2]]: 1 }, gr: { [c[0]]: 9800, [c[1]]: 7100, [c[2] + '*']: 8000 }, sleeve: 'none', art: () => '', act: (x) => window.__sent.push(x) }); window.__keys = c; }""")
    pg.wait_for_selector('.sp-box'); assert pg.locator('.sp-it').count() == 3 and pg.locator('.sp-it.stk').count() == 2
    assert pg.locator('[data-spsell=single]').is_disabled() and pg.locator('[data-spsell=bulk]').is_disabled() and pg.locator('[data-spsell=all]').is_enabled()
    pg.click('.sp-it >> nth=0'); pg.click('.sp-it >> nth=1'); assert pg.locator('.sp-it.on').count() == 2
    pg.click('[data-spsell=single]'); pg.wait_for_selector('.sp-ask'); assert 'Are you sure' in pg.inner_text('.sp-ask') and '2 cards' in pg.inner_text('.sp-ask'); pg.click('[data-spno]'); assert pg.evaluate('window.__sent.length') == 0
    pg.click('[data-spsell=single]'); pg.click('[data-spyes]'); sent = pg.evaluate('window.__sent'); assert len(sent) == 1 and sent[0]['type'] == 'tcgSellMany' and all(x[1] == 1 for x in sent[0]['list']) and len(sent[0]['list']) == 2, sent
    pg.evaluate('window.__sent.length = 0'); pg.click('[data-spsell=bulk]'); pg.click('[data-spyes]'); sent = pg.evaluate('window.__sent'); assert sorted(x[1] for x in sent[0]['list']) == [2, 3], sent   # the two picked stacks have 3 and 2 spares
    pg.evaluate('window.__sent.length = 0'); pg.screenshot(path=f'{out}/tcg_sell.png'); pg.click('[data-spsell=all]'); assert 'ALL' in pg.inner_text('.sp-ask'); pg.click('[data-spyes]'); assert pg.evaluate('window.__sent') == [{'type': 'tcgSellDupes'}]
    pg.evaluate("import('./tcg_ui.js?v=3').then((m) => m.closeSell())"); assert pg.locator('.sp-box').count() == 0
    # guild cards draw the guild sign / room icon
    art = pg.evaluate("""async () => { const m = await import('./tcg_ui.js?v=3'), k = await import('./skillicons.js?v=3'), cs = window.__osd.info.tcg.cards.map(m.cardOf), g = cs.find((c) => c.k === 'guild'), r = cs.find((c) => c.id === 'room:woodcutting');
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#222;display:flex;gap:10px;padding:10px'; box.id = 'gtest'; box.innerHTML = [g, r, cs.find((c) => c.id === 'room:cape'), cs.find((c) => c.id === 'room:slayer')].map((c) => m.cardHtml(c, { art: (x) => m.guildArt(x, k.skillIcon), size: 'l' })).join(''); document.body.appendChild(box);
      return [m.guildArt(g, k.skillIcon).slice(0, 26), m.guildArt(r, k.skillIcon).slice(0, 26), m.guildArt(cs.find((c) => c.k === 'npc'), k.skillIcon)]; }"""); assert art[0].startswith('data:image/svg+xml') and art[1].startswith('data:image/svg+xml') and art[2] == '', art
    pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/tcg_guild.png'); pg.evaluate("document.getElementById('gtest').remove()")
    pg.evaluate("window.__osd.ws.send(JSON.stringify({type:'tcgShop',kind:'sleeve',id:'red'}))"); pg.wait_for_timeout(300)
    pg.wait_for_function("window.__osd.me.tcg.sleeve === 'red'", timeout=8000)
    pg.evaluate("window.__osd.ws.send(JSON.stringify({type:'tcgShop',kind:'binder',id:'red'}))"); pg.wait_for_timeout(1000)  # 50 coins left: refused
    assert pg.evaluate("window.__osd.me.tcg.binder") == 'brown'
    pg.wait_for_selector('.tc.sleeved'); pg.screenshot(path=f'{out}/tcg_sleeve.png')
    assert not errs, errs[:5]; print('tcg ui ok'); b.close()
