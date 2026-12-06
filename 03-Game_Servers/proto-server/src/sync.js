// Optional online database mirror (Supabase). The game keeps running from its local save files exactly as before; when
// SUPABASE_URL and SUPABASE_SERVICE_KEY are set, every player's profile, skills, monster stats, achievements, XP snapshots
// and full character save are ALSO written to Supabase (write-behind: never blocks the game, retries on the next save).
// Schema: 07-Infrastructure/supabase/schema.sql   Guide: 01-Documentation/SUPABASE_SETUP.md
// The service key is a server secret. It must never be sent to a browser or put in a zip.

const slug = (n) => String(n).toLowerCase();
const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

export class CloudSync {
  constructor({ url, key, fetchFn = globalThis.fetch, now = Date.now, log = console, minGapMs = 60_000, snapshotGapMs = 3_600_000, timeoutMs = 8000 } = {}) {
    // a pasted ".../rest/v1/" ending is tolerated
    this.url = url ? String(url).trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '') : ''; this.key = key || ''; this.fetchFn = fetchFn; this.now = now; this.log = log;
    this.minGapMs = minGapMs; this.snapshotGapMs = snapshotGapMs; this.timeoutMs = timeoutMs;
    this.last = new Map(); this.lastSnap = new Map(); this.lastWarn = 0; this.inflight = new Set();
  }
  static fromEnv(env = process.env, opts = {}) { return new CloudSync({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY, ...opts }); }
  get enabled() { return !!(this.url && this.key); }

  async post(table, rows, conflict) {
    if (!rows.length) return;
    // legacy service_role keys are JWTs (sent as Bearer); new sb_secret_ keys go in the apikey header only
    const res = await this.fetchFn(`${this.url}/rest/v1/${table}${conflict ? `?on_conflict=${conflict}` : ''}`, {
      method: 'POST', signal: AbortSignal.timeout(this.timeoutMs),
      headers: { apikey: this.key, ...(this.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + this.key } : {}), 'Content-Type': 'application/json', Prefer: (conflict ? 'resolution=merge-duplicates,' : '') + 'return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  }

  // any REST call with the service key (used by the Admin Dashboard bridge): returns parsed JSON, or null for an empty answer
  async rest(method, pathAndQuery, body) {
    const res = await this.fetchFn(`${this.url}/rest/v1/${pathAndQuery}`, {
      method, signal: AbortSignal.timeout(this.timeoutMs),
      headers: { apikey: this.key, ...(this.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + this.key } : {}), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!res.ok) throw new Error(`${pathAndQuery.split('?')[0]}: HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
    const t = await res.text(); return t ? JSON.parse(t) : null;
  }

  // Startup check: one tiny read so a wrong address or key shows up right away in the console, in plain words.
  async selfTest() {
    if (!this.enabled) return { ok: false, msg: 'off (no SUPABASE_URL / SUPABASE_SERVICE_KEY found)' };
    try {
      const res = await this.fetchFn(`${this.url}/rest/v1/players?select=slug&limit=1`, { signal: AbortSignal.timeout(this.timeoutMs), headers: { apikey: this.key, ...(this.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + this.key } : {}) } });
      if (res.ok) return { ok: true, msg: 'connected' };
      const why = res.status === 401 || res.status === 403 ? 'the key was refused (use the service_role / secret key here, not the anon key)' : res.status === 404 ? 'the "players" table is missing (run 07-Infrastructure/supabase/schema.sql)' : 'HTTP ' + res.status;
      return { ok: false, msg: why };
    } catch (e) { return { ok: false, msg: 'could not reach ' + this.url + ' (' + (e && e.message ? e.message : e) + ')' }; }
  }

  // how many of each item are in the pack (noted items count as the real item). Sent only when the hero's profile is public.
  // quest progress for the website: { points, list: [{ id, name, state (0 not started, 1 in progress, 2 done), met, total, who: [names met] }] }. Empty for a private profile.
  questRow(game, p) {
    if (p.privacy.profile === false) return {};
    return { points: p.qp || 0, list: game.questDefs().map((d) => { const v = game.questView(p, d); return { id: d.id, name: d.name, state: v.state, met: v.met.length, total: v.total, done_at: p.quests[d.id].at || null, who: v.met.map((id) => (game.npcs[id] || {}).name || id) }; }) };
  }
  packCounts(p, list = p.inv) {
    const out = {};
    for (const s of list || []) { if (!s || typeof s.id !== 'string' || !(s.qty > 0)) continue; const id = s.id.startsWith('note_') ? s.id.slice(5) : s.id; out[id] = (out[id] || 0) + s.qty; }
    return out;
  }

  rows(game, p, save, online) {
    const prof = game.profileOf(p, online), who = slug(p.name);
    return {
      player: { slug: who, name: p.name, public: p.privacy.profile !== false, online, last_seen: iso(this.now()), created_at: iso(p.created), sessions: p.sessions, play_ms: Math.round(game.playMsOf(p)),
      // the active pet rides in the equip json (no schema change)
        combat: prof.combat, total_level: prof.totalLevel, total_xp: prof.totalXp, look: p.look || null, equip: { ...(p.equip || {}), ...(p.pet ? { pet: p.pet } : {}) }, slayer: prof.slayer, bones_buried: prof.bonesBuried, ...(this.legacyQuests ? {} : { quests: this.questRow(game, p) }), ...(this.legacyTcg ? {} : { tcg: game.tcgRow(p) }), ...(this.legacyBank ? {} : { bank: p.privacy.profile !== false ? this.packCounts(p, p.storage && p.storage.items) : {} }), ...(this.legacyInv ? {} : { inv: p.privacy.profile !== false ? this.packCounts(p) : {} }), ...(this.legacyGuild || !prof.guild ? {} : { guild_rank: prof.guild.rank, guild_xp: prof.guild.xp, guild: prof.guild.stats }), ...(this.legacyPets ? {} : { pets: p.pets || [], pet_count: (p.pets || []).length }), updated_at: iso(this.now()) },
      skills: prof.skills.map((s) => ({ player: who, skill: s.id, xp: s.xp, level: s.level })),
      monsters: prof.monsters.map((m) => ({ player: who, monster: m.id, killed: m.kc > 0, kc: m.kc, pb: m.pb, kc_last_session: m.kc4lastsession, sessions: m.sessions, last_kill: iso(m.last_kill) })),
      bones: prof.bones.map((b) => ({ player: who, bone: b.id, buried: b.buried, xp_each: b.xp })),
      achievements: Object.entries(p.achievements).map(([id, at]) => ({ player: who, achievement: id, unlocked_at: iso(at) })),
      comp: [p.comp, p.compPrev].filter((x) => x && x.gain >= 0).map((x) => ({ week: x.w, slug: who, name: p.name, skill: x.skill, gained: x.gain, updated_at: iso(this.now()) })),
      character: { slug: who, data: save, updated_at: iso(this.now()) },
      snapshot: { player: who, taken_at: iso(this.now()), total_xp: prof.totalXp, skills: Object.fromEntries(prof.skills.map((s) => [s.id, s.xp])), ...(this.legacyKills ? {} : { kills: prof.monsters.reduce((a, m) => a + (m.kc || 0), 0) }) },
    };
  }

  // Call whenever a player is saved. final = they are leaving (always sends, marks them offline, takes an XP snapshot).
  player(game, p, save, final = false) {
    if (!this.enabled) return null; const who = slug(p.name), t = this.now();
    if (!final && t - (this.last.get(who) || 0) < this.minGapMs) return null;
    if (this.inflight.has(who) && !final) return null;
    this.last.set(who, t); this.inflight.add(who);
    const r = this.rows(game, p, save, !final);
    const snap = final || t - (this.lastSnap.get(who) || 0) >= this.snapshotGapMs;
    const job = (async () => {
      for (let attempt = 0; ; attempt++) { // an older database may lack the guild (schema v4) or pets (v3) columns: keep syncing without them and say what to run
        try { await this.post('players', [r.player], 'slug'); break; } catch (e) {
          const msg = String(e.message);
          if (attempt < 6 && /guild_rank|guild_xp|guild/.test(msg) && !this.legacyGuild) { this.legacyGuild = true; delete r.player.guild_rank; delete r.player.guild_xp; delete r.player.guild; this.warn(new Error('database has no guild columns yet: run 07-Infrastructure/supabase/migrate_v3_to_v4.sql (syncing without them)')); continue; }
          if (attempt < 6 && /pet_count|pets/.test(msg) && !this.legacyPets) { this.legacyPets = true; delete r.player.pets; delete r.player.pet_count; this.warn(new Error('database has no pets columns yet: run 07-Infrastructure/supabase/migrate_v2_to_v3.sql (syncing without them)')); continue; }
          if (attempt < 6 && /\binv\b/.test(msg) && !this.legacyInv) { this.legacyInv = true; delete r.player.inv; this.warn(new Error('database has no inv column yet: run 07-Infrastructure/supabase/migrate_v6_to_v7.sql (syncing without it)')); continue; }
          if (attempt < 6 && /\bbank\b/.test(msg) && !this.legacyBank) { this.legacyBank = true; delete r.player.bank; this.warn(new Error('database has no bank column yet: run 07-Infrastructure/supabase/migrate_v7_to_v8.sql (syncing without it)')); continue; }
          if (attempt < 6 && /\bquests\b/.test(msg) && !this.legacyQuests) { this.legacyQuests = true; delete r.player.quests; this.warn(new Error('database has no quests column yet: run 07-Infrastructure/supabase/migrate_v8_to_v9.sql (syncing without it)')); continue; }
          if (attempt < 6 && /\btcg\b/.test(msg) && !this.legacyTcg) { this.legacyTcg = true; delete r.player.tcg; this.warn(new Error('database has no tcg column yet: run 07-Infrastructure/supabase/migrate_v10_to_v11.sql (syncing without it)')); continue; }
          throw e;
        }
      }
      await Promise.all([this.post('player_skills', r.skills, 'player,skill'), this.post('player_monsters', r.monsters, 'player,monster'), this.post('player_achievements', r.achievements, 'player,achievement'), this.post('player_bones', r.bones, 'player,bone'), this.post('characters', [r.character], 'slug'), snap ? this.snapshotPost(r.snapshot) : null]);
      if (!this.legacyComp) await this.post('comp_scores', r.comp, 'week,slug').catch((e) => { if (!/comp_scores/.test(String(e.message))) throw e; this.legacyComp = true; this.warn(new Error('database has no comp_scores table yet: run 07-Infrastructure/supabase/migrate_v9_to_v10.sql (Skill of the Week scores are not shared until then)')); });
      if (snap) this.lastSnap.set(who, t);
    })().catch((e) => { this.last.set(who, 0); this.warn(e); }).finally(() => this.inflight.delete(who));
    return job;
  }
  // the kills column (schema v5) may be missing in an older database: keep taking snapshots without it
  async snapshotPost(row) {
    try { await this.post('xp_snapshots', [row]); } catch (e) {
      if (!/kills/.test(String(e.message)) || this.legacyKills) throw e;
      this.legacyKills = true; delete row.kills; this.warn(new Error('database has no kills column yet: run 07-Infrastructure/supabase/migrate_v4_to_v5.sql (taking XP snapshots without it)')); await this.post('xp_snapshots', [row]);
    }
  }
  warn(e) { const t = this.now(); if (t - this.lastWarn > 60_000) { this.lastWarn = t; this.log.warn('[cloud sync] ' + (e && e.message ? e.message : e) + ' (will retry on the next save; the game is unaffected)'); } }
}
