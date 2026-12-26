// One live call to the paid AI API with the shared server settings (state/ai.env). Prints the status, the model and the first
// words of the answer, never the key. Used to prove Workers AI answers (REQ-086) after a deploy.
const key = process.env.AI_API_KEY ?? '';
const acct = process.env.CLOUDFLARE_ACCOUNT_ID ?? '';
const base = (process.env.AI_API_BASE ?? (acct ? `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/v1` : '')).replace(/\/$/, '');
const model = process.env.AI_TEXT_MODEL ?? '@cf/meta/llama-4-scout-17b-16e-instruct';
if (!key || !base) { console.log('FAIL no AI_API_KEY or base in the server settings'); process.exit(1); }
const r = await fetch(`${base}/chat/completions`, {
  method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify({ model, max_tokens: 20, messages: [{ role: 'user', content: 'Reply with the single word: ready' }] })
});
const j = await r.json().catch(() => ({}));
const text = String(j?.choices?.[0]?.message?.content ?? '').slice(0, 60);
console.log(`${r.ok && text ? 'ok' : 'FAIL'} status ${r.status} model ${model} tokens ${j?.usage?.total_tokens ?? '?'} answer "${text}" ${r.ok ? '' : JSON.stringify(j?.errors ?? j).slice(0, 200)}`);
if (!(r.ok && text)) process.exit(1);
// then the website's AI on a set of ordinary questions per brand (infra/jobs/zillions/site-ai/try.mjs)
await import('./site-ai/try.mjs').catch((e) => { console.log(`FAIL site AI: ${e.message}`); process.exitCode = 1; });
