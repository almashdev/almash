import 'server-only';
import { runAgent, localModel, STEP_SCHEMA, type BrandChat, type ChatTool } from '@kit/chat/index.ts';
import type { ChatDb, StaffDb, VisitorDeps } from '@kit/chat/server.ts';
import { call } from './db';
import { env } from './env';
import { brands, publicSettings } from './settings';

// Live chat on almash.ca (kit chat, migration 0023). The assistant is the server's own model; it answers from the
// facts below (the same settings and company list the pages use) and hands over to a person for anything else.
// The site takes enquiries only: no prices, no bookings, so the assistant may not state any amount.
type J = Record<string, unknown>;

export const chatDb: ChatDb = {
  open: (p) => call<J>('chat_open', p),
  poll: (token, after) => call<J>('chat_poll', token, after),
  typing: (token) => call<boolean>('chat_typing', token),
  visitorMessage: (token, body) => call<J>('chat_visitor_message', token, body),
  aiReply: (token, p) => call<J>('chat_ai_reply', token, p),
  handoff: (token, reason, message) => call<J>('chat_handoff', token, reason, message),
  contact: (token, p) => call<J>('chat_contact', token, p),
  staffNote: (token, note) => call<J>('chat_staff_note', token, note)
};
export const staffDb: StaffDb = {
  inbox: (by, p) => call<J>('chat_inbox', by, p),
  counts: (by) => call<J>('chat_counts', by),
  thread: (by, p) => call<J>('chat_thread', by, p),
  act: (by, action, p) => call<J>('chat_staff_do', by, action, p)
};

const companies: ChatTool = {
  description: 'Lists the Almash companies and what each does. No args.',
  async run() {
    const list = await brands();
    return { ok: true, note: list.map((b) => `${b.name}: ${b.summary ?? 'see the companies page'}`).join('; ') || 'No companies are listed yet.' };
  }
};

export async function almashChat(): Promise<BrandChat> {
  const [s, list] = await Promise.all([publicSettings(), brands()]);
  const where = s.company_location ? ` in ${s.company_location}` : '';
  return {
    brand: 'Almash',
    about: `the assistant in the live chat of almash.ca, the site of Almash, a company${where} that runs several businesses. The site takes company enquiries, partnership and press questions, and job applications.`,
    facts: () => [
      `Companies: ${list.map((b) => `${b.name}${b.summary ? ` (${b.summary})` : ''}`).join('; ') || 'listed on the companies page'}.`,
      s.careers_apply_open ? 'Jobs: open roles and the application form are on the Careers page (/careers).' : 'Jobs: the Careers page (/careers) shows the open roles.',
      'Enquiries: the Contact page (/contact) sends a message to the team, who reply by email or phone.',
      'Each company handles its own customers: for a product or service question, point the visitor to that company on the Companies page.'
    ].join('\n'),
    allowed: () => ({ cents: [], percents: [] }),
    neverSay: ['guarantee', 'discount'],
    tools: { companies },
    faqs: [
      { topic: 'jobs', test: /\b(job|jobs|hiring|careers?|apply|vacanc)/, reply: () => 'You can see the open roles and apply on our Careers page, at /careers.' },
      { topic: 'contact', test: /\b(contact|email address|reach you|get in touch)\b/, reply: () => 'The Contact page, at /contact, sends your message to our team. They reply by email or phone.' }
    ],
    // an enquiry the team sees in Enquiries and the hub; the same function the Contact form uses (one implementation)
    async lead(a) {
      if (!a.email && !a.phone) return { ok: false, missing: 'an email address or a phone number' };
      if (!a.name) return { ok: false, missing: 'a name' };
      const phone = typeof a.phone === 'string' && a.phone ? (a.phone.replace(/[^0-9+]/g, '').startsWith('+') ? a.phone.replace(/[^0-9+]/g, '') : `+1${a.phone.replace(/\D/g, '')}`) : undefined;
      try {
        const r = await call<{ id: string }>('enquiry_submit', { name: a.name, email: a.email, phone, message: a.note ?? 'Started in live chat.', topic: 'general', form: 'chat', source: 'chat', path: '/' });
        return { ok: true, reference: r.id.slice(0, 8) };
      } catch { return { ok: false, missing: 'a valid email address or phone number' }; }
    },
    leadThanks: (name, ref) => `Thanks${name ? `, ${name}` : ''}. Your message is with our team (reference ${ref}). They will reply by email or phone.`
  };
}

/** The visitor route's dependencies: the assistant runs on the server's own model (LLM_URL, LLM_MODEL). */
export async function visitorDeps(): Promise<VisitorDeps> {
  const brand = await almashChat();
  const base = env.get('LLM_URL'), model = env.get('LLM_MODEL') ?? 'carmacars-llm';
  return {
    db: chatDb,
    greeting: () => 'Hi, this is the Almash assistant. Ask about our companies, jobs or enquiries, or ask for a person.',
    answer: async (st, text) => {
      // without LLM_URL the common questions (jobs, contact) still answer from the facts; anything else goes to a person
      const ask = base ? localModel({ base, model, schema: STEP_SCHEMA })
        : async () => ({ ok: false as const, reason: 'unavailable' as const, message: 'The local model is not set up (LLM_URL)' });
      return runAgent(brand, ask, { history: st.history, text, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone });
    }
  };
}
