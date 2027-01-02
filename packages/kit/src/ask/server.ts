// The server's side of the questions of the agents (REQ-161). The business route proves who asks and calls askAction; sql/ask.sql.tmpl decides what they see and may do.
type J = Record<string, unknown>;
export interface AskDeps {
  /** app.ask_read(staff, what, p), through the business's own staff door */ read(what: 'list' | 'count', p: J): Promise<unknown>;
  /** app.ask_do(staff, do, p), the same way */ act(what: 'answer' | 'later' | 'settings', p: J): Promise<unknown>;
  /** the words of a refusal the person may read; null for anything else */ refusal?(e: unknown): string | null;
}
const pick = (b: J, keys: readonly string[]): J => Object.fromEntries(keys.filter((k) => typeof b[k] === 'string' && b[k] !== '' || typeof b[k] === 'number').map((k) => [k, b[k]]));

/** One staff request: {action: 'read', what: 'list' | 'count', days?} or {action: 'do', do: 'answer' | 'later' | 'settings', ...}. */
export async function askAction(d: AskDeps, body: J): Promise<J> {
  try {
    if (body.action === 'read' && (body.what === 'list' || body.what === 'count')) return { ok: true, data: await d.read(body.what, pick(body, ['days'])) };
    if (body.action === 'do' && body.do === 'answer') return { ok: true, data: await d.act('answer', { ...pick(body, ['id', 'key', 'text']), via: body.via === 'app' ? 'app' : 'web' }) };
    if (body.action === 'do' && body.do === 'later') return { ok: true, data: await d.act('later', { ...pick(body, ['id', 'in']), ...(typeof body.in === 'number' ? { in: String(body.in) } : {}) }) };
    if (body.action === 'do' && body.do === 'settings' && body.set && typeof body.set === 'object' && !Array.isArray(body.set)) return { ok: true, data: await d.act('settings', body.set as J) };
  } catch (e) {
    const said = d.refusal ? d.refusal(e) : e instanceof Error && /^(P0001|42501)$/.test(String((e as { code?: unknown }).code)) ? e.message : null;
    if (!said) console.error(`ask ${String(body.action).slice(0, 10)}: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`);
    return { ok: false, error: said ?? 'That did not work. Try again.' };
  }
  return { ok: false, error: 'action' };
}
