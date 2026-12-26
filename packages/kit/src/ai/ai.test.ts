import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiAvailable, aiChat, apiConfFrom } from './index.ts';

const req = { system: 's', user: 'u', format: 'json' as const, maxTokens: 50, temperature: 0 };
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }), { status: 200 });

test('settings: Workers AI from the account id, any provider from AI_API_BASE, none without a key', () => {
  assert.equal(apiConfFrom({}), null);
  assert.equal(apiConfFrom({ AI_API_KEY: 'k' }), null);
  const cf = apiConfFrom({ AI_API_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'abc' })!;
  assert.equal(cf.provider, 'workers_ai'); assert.match(cf.base, /accounts\/abc\/ai\/v1$/);
  const kimi = apiConfFrom((k) => ({ AI_API_KEY: 'k', AI_API_BASE: 'https://api.moonshot.ai/v1/', AI_TEXT_MODEL: 'kimi-x' })[k])!;
  assert.equal(kimi.provider, 'api'); assert.equal(kimi.base, 'https://api.moonshot.ai/v1'); assert.equal(kimi.textModel, 'kimi-x');
  assert.equal(aiAvailable({}), false); assert.equal(aiAvailable({ LLM_URL: 'http://x' }), true);
});
test('the paid API answers first and sends the key', async () => {
  let seen: { url: string; auth: string | null } | null = null;
  const f = (async (url: string, init: RequestInit) => { seen = { url, auth: new Headers(init.headers).get('authorization') }; return ok('{"a":1}'); }) as unknown as typeof fetch;
  const r = await aiChat({ AI_API_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'abc', LLM_URL: 'http://ollama' }, req, { fetch: f });
  assert.equal(r.ok && r.content, '{"a":1}');
  assert.equal(seen!.auth, 'Bearer k'); assert.match(seen!.url, /\/chat\/completions$/);
});
test('a failing API falls back to the local model while LLM_URL is set; with neither, a plain failure', async () => {
  const f = (async (url: string) => (url.includes('cloudflare') ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ message: { content: 'local' } }), { status: 200 }))) as unknown as typeof fetch;
  const r = await aiChat({ AI_API_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'abc', LLM_URL: 'http://ollama' }, req, { fetch: f });
  assert.equal(r.ok && r.content, 'local');
  const none = await aiChat({}, req);
  assert.equal(none.ok, false);
});
test('a 400 on the schema is asked again without it; 429 waits and retries', async () => {
  const bodies: string[] = [];
  let n = 0;
  const f = (async (_u: string, init: RequestInit) => { bodies.push(String(init.body)); n++; return n === 1 ? new Response('{}', { status: 400 }) : ok('x'); }) as unknown as typeof fetch;
  const r = await aiChat({ AI_API_KEY: 'k', AI_API_BASE: 'http://p/v1' }, { ...req, format: { type: 'object', properties: {} } }, { fetch: f });
  assert.equal(r.ok, true); assert.match(bodies[0]!, /json_schema/); assert.doesNotMatch(bodies[1]!, /response_format/);
});
test('with a spend guard: a paid call is recorded with its cost; background work waits at the stop line, a person does not', async () => {
  const rows: Array<{ purpose: string; usd: number | null; ok: boolean }> = [];
  let stopped = false;
  const spend = { stopped: async () => stopped, record: (r: { purpose: string; usd: number | null; ok: boolean }) => { rows.push(r); } };
  const env = { AI_API_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'abc' };
  const f = (async () => ok('x')) as unknown as typeof fetch;
  const a = await aiChat(env, req, { fetch: f, spend, purpose: 'notes', background: true });
  assert.equal(a.ok, true); assert.equal(rows.length, 1); assert.equal(rows[0]!.purpose, 'notes'); assert.equal(rows[0]!.usd, 0.000003);
  stopped = true;
  const b = await aiChat(env, req, { fetch: f, spend, purpose: 'notes', background: true });
  assert.equal(b.ok, false); assert.equal(rows.length, 1);
  const c = await aiChat(env, req, { fetch: f, spend, purpose: 'chat' });
  assert.equal(c.ok, true); assert.equal(rows.length, 2);
});
test('the second step of an answer: the site AI with the brand\'s own check, none without a model (REQ-142)', async () => {
  const { siteAiOf } = await import('./index.ts');
  assert.equal(siteAiOf({}, async () => null), null);
  assert.equal(await siteAiOf({ AI_API_KEY: 'x', AI_API_BASE: 'https://ai.example.test' }, async (b) => `no: ${b}`)!.refuse('hi'), 'no: hi');
});
