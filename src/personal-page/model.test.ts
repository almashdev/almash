import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPageDomains } from './domains.ts';
import { HANDLE_RE, pageRefCookie, readPageRef, suggestHandle } from './model.ts';

test('a name becomes a valid address', () => {
  assert.equal(suggestHandle('Zoé  O\'Neil-Lee'), 'zoe-o-neil-lee');
  assert.equal(suggestHandle('李'), '');
  for (const n of ['Jordan Lee', 'A'.repeat(29) + ' bcd']) assert.match(suggestHandle(n), HANDLE_RE);
});
test('the visit cookie round-trips and refuses anything else', () => {
  assert.equal(readPageRef(`a=1; ${pageRefCookie('jordan-lee').split(';')[0]}; b=2`), 'jordan-lee');
  for (const c of [null, '', 'ak_page=', 'ak_page=<script>', 'xak_page=jordan']) assert.equal(readPageRef(c), null);
  assert.throws(() => pageRefCookie('a;b'));
});
test('a missing record is a no, a DNS failure says nothing', async () => {
  const out: unknown[] = [];
  const names = ['yes.example.test', 'other.example.test', 'gone.example.test', 'broken.example.test'];
  const db = { rpc: async (fn: string, a?: { p?: { domain: string; found: boolean | null } }) => {
    if (fn === 'page_domains_due') return names.map((domain, i) => ({ id: String(i), domain, token: 'tok' })) as never;
    out.push(a!.p!.found); return null as never; } };
  const txt = async (n: string) => {
    if (n.includes('yes')) return [['unrelated'], ['t', 'ok']];
    if (n.includes('other')) return [['someone-else']];
    throw Object.assign(new Error('x'), { code: n.includes('gone') ? 'ENOTFOUND' : 'ESERVFAIL' });
  };
  assert.deepEqual(await checkPageDomains(db, txt), { checked: 4, verified: 1 });
  assert.deepEqual(out, [true, false, false, null]);
});
