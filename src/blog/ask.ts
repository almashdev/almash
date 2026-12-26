// REQ-085/087: the model call of the pipeline: the paid API first, the server's own model while LLM_URL is set (kit ai).
import { aiChat, type AiSpend } from '../ai/index.ts';
import type { Ask } from './pipeline.ts';
import { POST_SCHEMA } from './prompt.ts';

const parse = (s: string): unknown => {
  const t = s.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { return JSON.parse(t); } catch { const m = /\{[\s\S]*\}/.exec(t); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } }
};

/** An `Ask` on the brand's AI settings (AI_API_KEY and CLOUDFLARE_ACCOUNT_ID, or LLM_URL). `timeoutMs` defaults to 15 minutes. */
export function aiAsk(env: Record<string, string | undefined> | ((k: string) => string | undefined), o: { timeoutMs?: number; fetch?: typeof fetch; spend?: AiSpend } = {}): Ask {
  return async (system, user) => {
    const r = await aiChat(env, { system, user, format: POST_SCHEMA as unknown as Record<string, unknown>, maxTokens: 2200, temperature: 0.8 }, { timeoutMs: o.timeoutMs ?? 900_000, fetch: o.fetch, purpose: 'blog_post', background: true, spend: o.spend });
    if (!r.ok) return { ok: false, message: r.message };
    const json = parse(r.content);
    return json && typeof json === 'object' ? { ok: true, json } : { ok: false, message: 'The model did not answer one JSON object' };
  };
}
