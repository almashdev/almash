const WARMING = 'The server\'s local model is warming up: try again in a few minutes';
/** A schema Ollama can turn into a grammar: an object with properties. Anything else asks for plain JSON mode. */
export function formatFor(schema) {
    return schema && schema.type === 'object' && schema.properties && typeof schema.properties === 'object' ? schema : 'json';
}
export async function ollamaChat(base, model, c, timeoutMs, f = fetch) {
    const ask = async (format) => {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), timeoutMs);
        try {
            const r = await f(`${base.replace(/\/$/, '')}/api/chat`, {
                method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    model, stream: false, keep_alive: '30m', format,
                    messages: [{ role: 'system', content: c.system }, { role: 'user', content: c.user, ...(c.images?.length ? { images: c.images.map((b) => b.replace(/^data:[^,]*,/, '')) } : {}) }],
                    options: { temperature: c.temperature, num_predict: c.maxTokens, num_ctx: 8192 }
                })
            });
            const j = (await r.json().catch(() => null));
            if (r.status === 404 || /not found|pull/i.test(j?.error ?? ''))
                return { ok: false, reason: 'unavailable', message: WARMING };
            if (!r.ok)
                return format !== 'json' && r.status >= 400 && r.status < 500 ? { refused: true } : { ok: false, reason: 'unavailable', message: `The local model answered ${r.status}${j?.error ? `: ${j.error.slice(0, 160)}` : ''}` };
            const content = j?.message?.content ?? '';
            return { ok: true, content, promptTokens: j?.prompt_eval_count ?? Math.ceil((c.system.length + c.user.length) / 4), outputTokens: j?.eval_count ?? Math.ceil(content.length / 4), model: `local:${model}` };
        }
        catch (e) {
            if (e instanceof Error && e.name === 'AbortError')
                return { ok: false, reason: 'timeout', message: `The local model did not answer within ${Math.round(timeoutMs / 1000)} seconds` };
            return { ok: false, reason: 'unavailable', message: 'The local model is not reachable' };
        }
        finally {
            clearTimeout(t);
        }
    };
    const first = await ask(c.format);
    if ('refused' in first) {
        const again = await ask('json');
        return 'refused' in again ? { ok: false, reason: 'unavailable', message: 'The local model refused the request' } : again;
    }
    return first;
}
/** The agent's ModelCall on the server's own model. Parses the JSON step; bad JSON is an invalid_output failure. */
export function localModel(o) {
    return async (system, prompt) => {
        const r = await ollamaChat(o.base, o.model, { system, user: prompt, format: formatFor(o.schema), maxTokens: o.maxTokens ?? 400, temperature: 0.2 }, o.timeoutMs ?? 300_000, o.fetch);
        if (!r.ok)
            return { ok: false, reason: r.reason, message: r.message };
        try {
            const data = JSON.parse(r.content);
            if (!data || typeof data.action !== 'string')
                throw new Error('no action');
            return { ok: true, data, usage: { inputTokens: r.promptTokens, outputTokens: r.outputTokens }, model: r.model };
        }
        catch {
            return { ok: false, reason: 'invalid_output', message: 'The local model did not answer with a valid step', usage: { inputTokens: r.promptTokens, outputTokens: r.outputTokens } };
        }
    };
}
