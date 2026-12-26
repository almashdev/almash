import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readScripts, scriptText } from './script-text.ts';

test('0043: the scripts a business starts with open in the form and are saved back as they are', () => {
  const sql = readFileSync(new URL('../../../db/migrations/0043_call_scripts.sql', import.meta.url), 'utf8');
  const all = [...sql.matchAll(/\('([a-z]+)', \$s\$([\s\S]*?)\$s\$::jsonb\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!)] as const);
  assert.deepEqual(all.map(([b]) => b), ['ajar', 'boook', 'zillions', 'cleanguys', 'adrunners', 'buyback'], 'every business on the shared line');
  for (const [b, scripts] of all) {
    const t = scriptText(scripts);
    assert.deepEqual(readScripts(t.situations, t.faq), { scripts }, b);
    // a price, a limit or a time would go stale here: staff read it from the record (911 and "20 seconds" are not policy)
    assert.ok(!/\d/.test(`${t.situations}\n${t.faq}`.replace(/\b911\b|\b20 seconds\b/g, '')), `${b} has a figure typed in`);
  }
});
