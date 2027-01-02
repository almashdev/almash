// What customers owe, the server's side (REQ-161). The business route proves who asks and calls collectAction; sql/collect.sql.tmpl decides.
type J = Record<string, unknown>;
export interface CollectDeps {
  /** app.collect_page(by), through the business's own staff door */ read(): Promise<unknown>;
  /** app.collect_do(by, p), the same way */ act(p: J): Promise<unknown>;
  /** the words of a refusal the person may read; null for anything else */ refusal?(e: unknown): string | null;
}
const said = (e: unknown, own?: (e: unknown) => string | null): string | null => (own ? own(e) : e instanceof Error && /^(P0001|42501|22023)$/.test(String((e as { code?: unknown }).code)) ? e.message : null);
const text = (v: unknown, n: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);

/** One staff request: action read, stop {item | person, why}, resume {id} or switch {what: ask | cash | disputes, on}. */
export async function collectAction(d: CollectDeps, body: J): Promise<J> {
  const action = String(body.action ?? '');
  try {
    if (action === 'read') return { ok: true, data: await d.read() };
    if (action === 'stop') return { ok: true, data: await d.act({ do: 'stop', item: text(body.item, 200), person: text(body.person, 120), why: text(body.why, 300) }) };
    if (action === 'resume' && Number.isSafeInteger(Number(body.id))) return { ok: true, data: await d.act({ do: 'resume', id: Number(body.id) }) };
    if (action === 'switch' && typeof body.on === 'boolean') return { ok: true, data: await d.act({ do: 'switch', what: text(body.what, 20) ?? 'ask', on: body.on }) };
  } catch (e) {
    const words = said(e, d.refusal);
    if (!words) console.error(`collect ${action}: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`);
    return { ok: false, error: words ?? 'That did not work. Try again.' };
  }
  return { ok: false, error: 'That action is not available.' };
}

export interface DisputeDeps {
  /** app.collect_agent(agent, name, p) */ agent(name: 'dispute_claim' | 'dispute_sent' | 'dispute_failed', p: J): Promise<unknown>;
  /** sends the whole file to the card company. refused: it said no and nothing was sent */
  send(dispute: string): Promise<{ sent: true; ref: string } | { sent: false; refused: string }>;
}
/** The finance agent answers a card dispute: claimed first, sent once. When nobody knows whether it went out, the claim stays for 15 minutes. */
export async function answerDispute(d: DisputeDeps, dispute: string): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  try { await d.agent('dispute_claim', { dispute }); } catch (e) { return { ok: false, error: said(e) ?? 'That did not work. Hand this back.' }; }
  let r: Awaited<ReturnType<DisputeDeps['send']>>;
  try { r = await d.send(dispute); } catch { return { ok: false, error: 'Nobody knows whether the evidence went out. Look at the dispute before it is sent again.' }; }
  if (!r.sent) { await d.agent('dispute_failed', { dispute }); return { ok: false, error: r.refused }; }
  await d.agent('dispute_sent', { dispute, ref: r.ref });
  return { ok: true, ref: r.ref };
}
