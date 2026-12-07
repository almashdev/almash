// REQ-085: the model call of the pipeline on the server's own model (Ollama), through the kit's chat client. No paid AI API.
import { ollamaChat } from '../chat/model.ts';
import type { Ask } from './pipeline.ts';
import { POST_SCHEMA } from './prompt.ts';

const parse = (s: string): unknown => {
  const t = s.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { return JSON.parse(t); } catch { const m = /\{[\s\S]*\}/.exec(t); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } }
};

/** An `Ask` on Ollama. No time limit short of `timeoutMs` (default 15 minutes: the model is small, slow and free). */
export function localAsk(o: { base: string; model: string; timeoutMs?: number; fetch?: typeof fetch }): Ask {
  return async (system, user) => {
    const r = await ollamaChat(o.base, o.model, { system, user, format: POST_SCHEMA as unknown as Record<string, unknown>, maxTokens: 2200, temperature: 0.8 }, o.timeoutMs ?? 900_000, o.fetch);
    if (!r.ok) return { ok: false, message: r.message };
    const json = parse(r.content);
    return json && typeof json === 'object' ? { ok: true, json } : { ok: false, message: 'The model did not answer one JSON object' };
  };
}
