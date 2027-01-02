// Is the link that brings calls and texts from Quo still on (0057)? Quo switches a webhook off after failed deliveries and tells
// nobody. Pure but for what it is given, so it is unit tested.
export type WebhookState = { state: 'on' | 'fixed' | 'off'; note?: string };
/** null: Quo did not answer, so nothing is known and nothing changes. A link that is missing or off is put on again once. */
export async function checkWebhook(o: { url: string; list: () => Promise<Array<{ url: string; status?: string | null }>>; connect: () => Promise<{ ok: true } | { ok: false; message: string }> }): Promise<WebhookState | null> {
  let all: Array<{ url: string; status?: string | null }>;
  try { all = await o.list(); } catch { return null; }
  if (all.some((w) => w.url === o.url && w.status === 'enabled')) return { state: 'on' };
  const r = await o.connect();
  return r.ok ? { state: 'fixed' } : { state: 'off', note: r.message };
}
