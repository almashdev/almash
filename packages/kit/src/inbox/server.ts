// One inbox for staff, the server's side (REQ-150). The business route proves who asks and calls inboxAction; sql/inbox.sql.tmpl decides
// what they may read and do. An email goes by the door staff already use for leads (app.lead_email_send), an answer in a chat by kit chat,
// which also emails it when the visitor left.
import { staffAction, type StaffDb } from '../chat/server.ts';
import { sendLeadEmail, type LeadEmailBrand } from '../email/lead-email.ts';

type J = Record<string, unknown>;
export interface InboxDeps {
  /** who asks: app.staff id */ by: string;
  /** app.inbox_read(by, p), through the business's own staff door */ read(p: J): Promise<unknown>;
  /** app.inbox_do(by, p), the same way */ act(p: J): Promise<unknown>;
  /** the look of the emails, the name they are signed with, and app.lead_email_send(by, p) the same way */
  email: { brand: LeadEmailBrand; from: string; send(p: J): Promise<unknown> };
  /** the business's chat database, for the email to a visitor who left */ chat?: StaffDb;
  /** the words of a refusal the person may read; null for anything else */ refusal?(e: unknown): string | null;
}
const pick = (b: J, keys: readonly string[]): J => Object.fromEntries(keys.filter((k) => typeof b[k] === 'string' && b[k] !== '' || typeof b[k] === 'number').map((k) => [k, b[k]]));

/** One staff request: action read (what: list | thread | history | find), do (do: link | unlink | take | release | done | undone | reply) or email. */
export async function inboxAction(d: InboxDeps, body: J): Promise<J> {
  const action = String(body.action ?? '');
  try {
    if (action === 'read') return { ok: true, data: await d.read(pick(body, ['what', 'tab', 'q', 'from', 'c', 'person', 'only', 'before'])) };
    if (action === 'email') {
      const r = await sendLeadEmail({ brand: d.email.brand, from: d.email.from, send: d.email.send, refusal: d.refusal, id: String(body.id ?? '').slice(0, 80), to: String(body.to ?? '').slice(0, 300), subject: String(body.subject ?? ''), body: String(body.body ?? '') });
      return r.ok ? { ok: true } : { ok: false, error: r.message };
    }
    if (action === 'do') {
      const p = pick(body, ['do', 'c', 'conv', 'to', 'at', 'channel', 'id', 'body']);
      if (p.do === 'reply' && p.channel === 'chat' && d.chat) {
        let refused: unknown = null;
        const r = await staffAction({ ...d.chat, act: async () => { try { return (await d.act(p)) as J; } catch (e) { refused = e; return { ok: false }; } } }, d.by, { action: 'reply', id: p.id, body: p.body });
        if (refused) throw refused;
        return r;
      }
      return { ok: true, data: await d.act(p) };
    }
  } catch (e) {
    const said = d.refusal ? d.refusal(e) : e instanceof Error && /^(P0001|42501|22023)$/.test(String((e as { code?: unknown }).code)) ? e.message : null;
    if (!said) console.error(`inbox ${action}: ${e instanceof Error ? e.message.slice(0, 200) : 'error'}`);
    return { ok: false, error: said ?? 'That did not work. Try again.' };
  }
  return { ok: false, error: 'action' };
}
