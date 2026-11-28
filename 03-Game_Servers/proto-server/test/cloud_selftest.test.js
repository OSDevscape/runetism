import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudSync } from '../src/sync.js';

const mk = (fetchFn, url = 'https://x.supabase.co', key = 'sb_secret_abc') => new CloudSync({ url, key, fetchFn });
test('cloud self-test: says plainly whether the database connection works', async () => {
  assert.equal((await mk(async () => ({ ok: true, status: 200 })).selfTest()).ok, true);
  assert.match((await mk(async () => ({ ok: false, status: 401 })).selfTest()).msg, /key was refused/);
  assert.match((await mk(async () => ({ ok: false, status: 404 })).selfTest()).msg, /schema\.sql/);
  assert.match((await mk(async () => { throw new Error('ENOTFOUND'); }).selfTest()).msg, /could not reach/);
  assert.equal((await mk(async () => ({ ok: true }), '', '').selfTest()).ok, false);
});
