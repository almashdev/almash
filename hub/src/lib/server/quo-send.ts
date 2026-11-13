import 'server-only';

// Outbound texts through Quo (the OpenPhone API): the key lives only in the hub's env (QUO_API_KEY). HUB_QUO_FAKE=1
// (tests and local runs, refused in production) records nothing and answers as sent.
export type TextSent = { ok: true; id: string } | { ok: false; error: string };
export async function quoSendText(from: string, to: string, content: string, fetcher: typeof fetch = fetch): Promise<TextSent> {
  if (process.env.HUB_QUO_FAKE === '1' && process.env.NODE_ENV !== 'production') return { ok: true, id: `fake-${crypto.randomUUID()}` };
  const key = process.env.QUO_API_KEY;
  if (!key) return { ok: false, error: 'The phone provider key is not set.' };
  try {
    const r = await fetcher('https://api.openphone.com/v1/messages', { method: 'POST', headers: { authorization: key, 'content-type': 'application/json' },
      body: JSON.stringify({ content, from, to: [to] }), signal: AbortSignal.timeout(8000) });
    const j = (await r.json().catch(() => null)) as { data?: { id?: string }; message?: string } | null;
    return r.ok && j?.data?.id ? { ok: true, id: j.data.id } : { ok: false, error: (j?.message ?? `The phone provider answered ${r.status}.`).slice(0, 200) };
  } catch { return { ok: false, error: 'The phone provider could not be reached.' }; }
}
