// REQ-087 (owner, Dec 7: "figure out what the best option is ... if we have a paid plan then we should disassemble the local
// model"): the one place a brand reaches a language model. A paid API first (Cloudflare Workers AI by default, or any
// provider that speaks the OpenAI Chat Completions shape, such as Kimi), the server's own Ollama second, only while LLM_URL
// is still set. Provider and model are settings, never code, so changing provider is a settings change (no lock-in).
// Same names as CarmaCars (REQ-836): AI_API_KEY, AI_API_BASE, CLOUDFLARE_ACCOUNT_ID, AI_TEXT_MODEL, AI_VISION_MODEL.
// Every failure is an answer, never a throw. `fetch` is passed in so tests run against a stand-in.
import { ollamaChat, type ChatOut, type OllamaChat } from '../chat/model.ts';
import type { SiteAi } from '../chat/site-ai.ts';
import { PRICE_DEFAULTS, pricePair, usdOf } from './spend.ts';

type Fetch = typeof fetch;
type Env = Record<string, string | undefined> | ((k: string) => string | undefined);
const get = (e: Env, k: string): string | undefined => (typeof e === 'function' ? e(k) : e[k])?.trim() || undefined;

export interface ApiConf { base: string; key: string; textModel: string; visionModel: string; provider: 'workers_ai' | 'api' }
export const API_DEFAULTS = { text: '@cf/meta/llama-4-scout-17b-16e-instruct', vision: '@cf/meta/llama-4-scout-17b-16e-instruct' } as const;

/** The paid API's settings, or null when no key is set. Without AI_API_BASE the base is Workers AI on CLOUDFLARE_ACCOUNT_ID. */
export function apiConfFrom(env: Env): ApiConf | null {
  const key = get(env, 'AI_API_KEY');
  const acct = get(env, 'CLOUDFLARE_ACCOUNT_ID');
  const base = (get(env, 'AI_API_BASE') ?? (acct ? `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/v1` : '')).replace(/\/$/, '');
  if (!key || !base) return null;
  return {
    base, key, provider: /api\.cloudflare\.com\/client\/v4\/accounts\/[^/]+\/ai\/v1$/.test(base) ? 'workers_ai' : 'api',
    textModel: get(env, 'AI_TEXT_MODEL') ?? API_DEFAULTS.text, visionModel: get(env, 'AI_VISION_MODEL') ?? API_DEFAULTS.vision
  };
}

export type AiRequest = OllamaChat;
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** One chat turn on the paid API. Rate limited or overloaded (429, 503, 529): waits and asks again, up to 4 times. */
export async function apiChat(conf: ApiConf, model: string, c: AiRequest, timeoutMs = 120_000, f: Fetch = fetch, waitMs = 3000): Promise<ChatOut> {
  const user = c.images?.length
    ? [{ type: 'text', text: c.user }, ...c.images.map((b) => ({ type: 'image_url', image_url: { url: b.startsWith('data:') ? b : `data:image/jpeg;base64,${b}` } }))]
    : c.user;
  const name = conf.provider === 'workers_ai' ? 'Workers AI' : 'The AI API';
  const once = async (schema: boolean): Promise<ChatOut | { busy: ChatOut } | { refused: true }> => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await f(`${conf.base}/chat/completions`, {
        method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${conf.key}` },
        body: JSON.stringify({
          model, stream: false, temperature: c.temperature, max_tokens: c.maxTokens,
          messages: [{ role: 'system', content: c.system }, { role: 'user', content: user }],
          ...(schema ? { response_format: c.format === 'json' ? { type: 'json_object' } : { type: 'json_schema', json_schema: { name: 'answer', schema: c.format } } } : {})
        })
      });
      const j = (await r.json().catch(() => null)) as { choices?: Array<{ message?: { content?: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } | string; errors?: Array<{ message?: string }> } | null;
      const why = (typeof j?.error === 'string' ? j.error : j?.error?.message ?? j?.errors?.[0]?.message ?? '').slice(0, 160);
      if (r.status === 429 || r.status === 503 || r.status === 529) return { busy: { ok: false, reason: 'unavailable', message: `${name} is busy` } };
      if (r.status === 401 || r.status === 403) return { ok: false, reason: 'unavailable', message: `${name} refused the key (${r.status})` };
      if (!r.ok) return schema && r.status === 400 ? { refused: true } : { ok: false, reason: 'unavailable', message: `${name} answered ${r.status}${why ? `: ${why}` : ''}` };
      const content = j?.choices?.[0]?.message?.content ?? '';
      return { ok: true, content, promptTokens: j?.usage?.prompt_tokens ?? Math.ceil((c.system.length + c.user.length) / 4), outputTokens: j?.usage?.completion_tokens ?? Math.ceil(content.length / 4), model: `${conf.provider}:${model}` };
    } catch (e) {
      return e instanceof Error && e.name === 'AbortError' ? { ok: false, reason: 'timeout', message: `${name} did not answer within ${Math.round(timeoutMs / 1000)} seconds` } : { ok: false, reason: 'unavailable', message: `${name} is not reachable` };
    } finally { clearTimeout(t); }
  };
  const go = async (schema: boolean): Promise<ChatOut | { refused: true }> => {
    let r = await once(schema);
    for (let i = 1; i < 4 && 'busy' in r; i++) { await sleep(waitMs * i); r = await once(schema); }
    return 'busy' in r ? r.busy : r;
  };
  const first = await go(true);
  if ('refused' in first) { const again = await go(false); return 'refused' in again ? { ok: false, reason: 'unavailable', message: `${name} refused the request` } : again; }
  return first;
}

/** The spend guard (REQ-107): `stopped` is spendGuard(...) over app.ai_spend; `record` calls app.ai_served_add. Both are the brand's. */
export interface AiSpend { stopped: () => Promise<boolean>; record: (row: { purpose: string; provider: string; ok: boolean; reason: string | null; model: string | null; ms: number; usd: number | null }) => void | Promise<void> }
export interface AiOpts { timeoutMs?: number; fetch?: Fetch; vision?: boolean; /** what the call is for, kept with its cost */ purpose?: string; /** background work (copy, scoring) waits at the stop line; a person's chat never does */ background?: boolean; spend?: AiSpend }

const priceOf = (env: Env, vision: boolean) => pricePair(get(env, vision ? 'AI_VISION_PRICE' : 'AI_TEXT_PRICE')) ?? (vision ? PRICE_DEFAULTS.vision : PRICE_DEFAULTS.text);

/** One model call: the paid API first; when it fails and the server's own model is still set (LLM_URL), that answers instead.
 *  With `spend`, each paid call is recorded with its cost, and background work skips the paid API once the month's stop line is reached. */
export async function aiChat(env: Env, c: AiRequest, o: AiOpts = {}): Promise<ChatOut> {
  const api = apiConfFrom(env);
  let last: ChatOut | null = null;
  if (api) {
    if (o.background && o.spend && (await o.spend.stopped().catch(() => false))) {
      last = { ok: false, reason: 'unavailable', message: 'Background AI is paused until next month (the spend line was reached)' };
    } else {
      const t0 = Date.now();
      last = await apiChat(api, o.vision ? api.visionModel : api.textModel, c, o.timeoutMs, o.fetch);
      if (o.spend) {
        const usd = last.ok ? usdOf(priceOf(env, !!o.vision), last.promptTokens, last.outputTokens) : null;
        void Promise.resolve(o.spend.record({ purpose: o.purpose ?? 'unknown', provider: api.provider, ok: last.ok, reason: last.ok ? null : last.reason, model: last.ok ? last.model : null, ms: Date.now() - t0, usd })).catch(() => undefined);
      }
      if (last.ok) return last;
    }
  }
  const base = get(env, 'LLM_URL');
  if (base) {
    const model = (o.vision ? get(env, 'LLM_VISION_MODEL') : get(env, 'LLM_MODEL')) ?? 'qwen2.5:3b';
    const local = await ollamaChat(base, model, c, o.timeoutMs ?? 300_000, o.fetch);
    if (local.ok || !last) return local;
  }
  return last ?? { ok: false, reason: 'unavailable', message: 'No AI is set up (AI_API_KEY, or CLOUDFLARE_ACCOUNT_ID with it)' };
}

/** True when any model is set: brands that offer a model-written feature check this and otherwise skip the feature. */
export const aiAvailable = (env: Env): boolean => !!apiConfFrom(env) || !!get(env, 'LLM_URL');

/** The website's AI as the second step of every automatic answer (REQ-142; chat/site-ai.ts): this brand's model, its spend guard and its database's
 *  money and promise check (`app.site_words_error`). Null when no model is set: the message moves on to the agents. */
export const siteAiOf = (env: Env, refuse: SiteAi['refuse'], spend?: AiSpend): SiteAi | null => (aiAvailable(env)
  ? { ask: (c, timeoutMs) => aiChat(env, c, { timeoutMs, purpose: 'site_chat', background: true, spend }), refuse } : null);
