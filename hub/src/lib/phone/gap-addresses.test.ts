import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Every alert, To do and email of 0057 opens its exact place: the page exists and holds what the address names.
const at = (p: string) => new URL(`../../../${p}`, import.meta.url);
const sql = readFileSync(at('db/migrations/0057_hub_gaps.sql'), 'utf8');
const pages: Record<string, [string, string[]]> = {
  '/staff?who=#who': ['src/app/(portal)/(owner)/staff/page.tsx', ['isId(sp.who)', 'id="who"', 'action="staff.phone"']],
  '/phone?channel=text': ['src/app/(portal)/(skeleton)/phone/page.tsx', ["'text'].includes(sp.channel"]],
  '/phone?thread=': ['src/app/(portal)/(skeleton)/phone/page.tsx', ["test(sp.thread ?? '')"]],
  '/phone#line': ['src/app/(portal)/(skeleton)/phone/page.tsx', ['id="line"', 'action="quo.connect"']],
  '/preferences#details': ['src/app/(portal)/(skeleton)/preferences/page.tsx', ['id="details"']],
  '/hiring#cand-': ['src/app/(portal)/(skeleton)/hiring/page.tsx', ['id={`cand-${c.id}`}', 'action="hire.noshow"']],
  '/meet/i/': ['src/app/meet/i/[token]/page.tsx', []],
  '/careers': ['../site/src/app/(public)/careers/page.tsx', []]
};
test('every address in 0057 exists', () => {
  const found = [...sql.matchAll(/'(\/(?:staff|phone|preferences|hiring|meet|careers)[^']*)'(?: \|\| [a-z._]+ \|\| '(#[a-z]+)')?/g)].map((m) => m[1]! + (m[2] ?? ''));
  assert.deepEqual([...new Set(found)].sort(), Object.keys(pages).sort());
  for (const [url, [file, holds]] of Object.entries(pages)) {
    assert.ok(existsSync(at(file)), `${url}: ${file}`);
    const src = readFileSync(at(file), 'utf8');
    for (const h of holds) assert.ok(src.includes(h), `${url}: ${h}`);
  }
});

test('a call note is as long in the pop-up as on the server', () => {
  assert.match(readFileSync(at('src/components/CallPanel.tsx'), 'utf8'), /id="call-note"[^>]*maxLength=\{NOTE_MAX\}/);
  assert.match(readFileSync(at('src/lib/server/actions.ts'), 'utf8'), /'call\.follow'[\s\S]{0,250}text: z\.string\(\)\.trim\(\)\.max\(NOTE_MAX\)/);
});
test('Did not come shows only when the hub knows who came', () =>
  assert.match(readFileSync(at('src/app/(portal)/(skeleton)/hiring/page.tsx'), 'utf8'), /\{inSite && st\.key === 'interview' && [^\n]*hire\.noshow/));
