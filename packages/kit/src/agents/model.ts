// REQ-050: what the Agents page and the runner's address share. The rules themselves are in the database (sql/role-agents.sql.tmpl).
export interface AgentRole {
  role: string; label: string; enabled: boolean; has_key: boolean; preview_only: boolean; note: string | null; tools: number; waiting: number | null;
  academy: { sections: number; passed: number; trained: boolean }; done_7d: number; handed_back_7d: number; failed_7d: number;
  /** Rules learned from how our people answered (sql/agents-learn.sql.tmpl), newest first, for an Admin. */ lessons?: Array<{ id: string; lesson: string; at: string }> | null;
  /** With sql/five-agents.sql.tmpl: what the staff calls this agent (never shown to a customer), its team, and its desks: its own work first, then
   *  the roles whose work it took over. The numbers above are those of all desks together. */ name?: string | null; team?: string | null; desks?: AgentRole[];
}
export interface AgentItem {
  /** Only a person writes in this conversation (kit 0.104.0). */
  person_only?: boolean;
  id: string; number: string; role: string; source: 'inbox' | 'todo' | 'routine' | 'staff'; title: string; status: 'queued' | 'running' | 'done' | 'handed_back' | 'failed' | 'cancelled';
  outcome: string | null; created_at: string; finished_at: string | null; asked_by: string | null; calls: Array<{ tool: string; state: 'read' | 'preview' | 'done' | 'refused' | 'old' }> | null;
}
/** One change an agent made (sql/agent-undo.sql.tmpl): what it was before and after, and why it has no undo (`why`), for an Admin. */
export interface AgentChange {
  id: string; at: string; number: string; role: string; tool: string; label: string | null; path: string | null;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null; why: string | null; undone: { at: string; by: string | null } | null;
}
/** One answer our people give customers (sql/agents-knowledge.sql.tmpl). `waits`: it says something else than `instead_of`, and an Admin picks. */
export interface KnownLine { id: string; topic: string; ask: string; answer: string; website: boolean; origin: 'staff' | 'admin'; status: 'active' | 'waits' | 'off'; at: string; taught_again: number; /** what the agent wrote in the weekly test, when that was wrong */ missed: string | null; instead_of: string | null; /** the agents use it, and an Admin says whether the website may */ asks?: boolean }
export interface AgentKnowledge { rows: KnownLine[]; /** our own figures, by the name a line uses for them */ settings: Array<{ write: string; about: string; now: string }>; /** the marks of the daily reader, last 7 days */ scores: { read: number; tone: number | null; useful: number | null; closing: number | null } }
/** `did` is there once the brand has sql/agent-undo.sql.tmpl, `knowledge` (for an Admin) once it has sql/agents-knowledge.sql.tmpl. */
export interface AgentOverview { admin: boolean; roles: AgentRole[]; items: AgentItem[]; did?: AgentChange[]; answers?: boolean; knowledge?: AgentKnowledge | null }

export const STATUS_WORDS: Record<AgentItem['status'], string> = { queued: 'Waiting', running: 'Working', done: 'Done', handed_back: 'Needs a person', failed: 'Failed', cancelled: 'Cancelled' };
export const SOURCE_WORDS: Record<AgentItem['source'], string> = { inbox: 'Someone waited for an answer', todo: 'Open To do', routine: 'Daily check', staff: 'Asked by staff' };

/** The desks of an agent: its own row in a business without the five agents. */
export const desksOf = (r: AgentRole): AgentRole[] => (r.desks?.length ? r.desks : [r]);
/** Who did it, for the staff: "Gordon", or "Gordon, Crew desk" when it was the work of a desk; the label where the agents have no names. */
export function agentName(roles: AgentRole[], role: string): string {
  const r = roles.find((x) => desksOf(x).some((d) => d.role === role)), desk = r && desksOf(r).find((d) => d.role === role);
  return !r || !desk ? role : !r.name ? desk.label : desk.role === r.role ? r.name : `${r.name}, ${desk.label} desk`;
}

/** One line on where an agent stands: the first thing that is missing, in the order an Admin fixes it. */
export function agentState(r: Pick<AgentRole, 'enabled' | 'has_key' | 'academy'>): string {
  if (!r.has_key) return 'Off: its key is not made yet';
  if (!r.academy.trained) return r.enabled ? 'Paused: it must pass its academy again' : `Off: ${r.academy.passed} of ${r.academy.sections} academy sections passed`;
  return r.enabled ? 'On' : 'Off: ready to switch on';
}

const words = (k: string) => { const s = k.replace(/_/g, ' ').trim().replace(/\btodo\b/gi, 'to do'); return s.charAt(0).toUpperCase() + s.slice(1); };
/** What an agent's tool did, in words: "Lead status", "To do close". */
export const toolWords = (tool: string): string => words(tool);
function shown(v: unknown, when: (iso: string) => string): string {
  if (v === null || v === undefined || v === '') return 'empty';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'object') return 'changed';
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return when(s);
  const w = /^[a-z]+(_[a-z]+)+$/.test(s) ? s.replace(/_/g, ' ') : s;
  return w.length > 160 ? `${w.slice(0, 160)}...` : w;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Each field that changed in one line, "Status: new to lost". An id says only that it changed. */
export function changeLines(c: Pick<AgentChange, 'before' | 'after'>, when: (iso: string) => string): string[] {
  const b = c.before ?? {}, a = c.after ?? {};
  return Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) =>
    [b[k], a[k]].some((v) => typeof v === 'string' && UUID.test(v)) ? `${words(k.replace(/_id$/, ''))}: changed` : `${words(k)}: ${shown(b[k], when)} to ${shown(a[k], when)}`);
}

/** The moment, short, in the business's time zone. */
export const day = (at: string, timeZone: string): string => new Intl.DateTimeFormat('en-CA', { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
/** One change in words: `undo` when an Admin can put it back, else `end` says why not, or who did. The page and every app show these. */
export interface ChangeRow { id: string; meta: string; what: string; label: string | null; path: string | null; lines: string[]; undo: boolean; end: string | null }
/** What each agent changed, newest first. Empty for staff, and in a brand without sql/agent-undo.sql.tmpl. */
export function changeRows(d: Pick<AgentOverview, 'did' | 'roles'>, timeZone = 'America/Toronto'): ChangeRow[] {
  const when = (iso: string) => day(iso, timeZone);
  return (d.did ?? []).map((c) => ({
    id: c.id, meta: `${agentName(d.roles, c.role)}, ${when(c.at)}, ${c.number}`, what: toolWords(c.tool), label: c.label && UUID.test(c.label) ? null : c.label, path: c.path, lines: changeLines(c, when), undo: !c.undone && !c.why,
    end: c.undone ? `Undone${c.undone.by ? ` by ${c.undone.by}` : ''}, ${when(c.undone.at)}` : c.why ? `No undo: ${c.why.charAt(0).toLowerCase()}${c.why.slice(1)}.` : null
  }));
}

/** The list of what we tell customers in the parts the page shows: two answers that differ, what waits for a Yes for the website, the lines in use by topic, and what was taken away. */
export function knownParts(k: AgentKnowledge): { differ: KnownLine[]; asks: KnownLine[]; topics: Array<[string, KnownLine[]]>; off: KnownLine[] } {
  const by = new Map<string, KnownLine[]>();
  for (const r of k.rows) if (r.status === 'active') by.set(r.topic, [...(by.get(r.topic) ?? []), r]);
  return { differ: k.rows.filter((r) => r.status === 'waits'), asks: k.rows.filter((r) => r.asks), topics: [...by], off: k.rows.filter((r) => r.status === 'off') };
}

const ACTIONS = new Set(['ask', 'cancel', 'retry', 'switch', 'note', 'undo', 'answer', 'person_only', 'agents_again', 'forget', 'know_add', 'know_on', 'know_off']);
/** The panel's form as the arguments of app.agent_desk_do(staff, action, p). Null for anything the panel does not send. */
export function deskAction(fd: FormData): { action: string; p: Record<string, unknown> } | null {
  const s = (k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max);
  const action = s('action', 20);
  if (!ACTIONS.has(action)) return null;
  if (['cancel', 'retry', 'undo', 'person_only', 'agents_again', 'forget', 'know_on', 'know_off'].includes(action)) return { action, p: { id: s('id', 40) } };
  if (action === 'answer') return { action, p: { id: s('id', 40), note: s('note', 1000) } };
  if (action === 'know_add') return { action, p: { topic: s('topic', 40), ask: s('ask', 200), answer: s('answer', 500), website: fd.get('website') !== null } };
  const role = s('role', 40);
  if (action === 'switch') return { action, p: { role, on: s('on', 5) === 'true' } };
  if (action === 'note') return { action, p: { role, note: s('note', 2000) } };
  return { action, p: { role, title: s('title', 200), detail: s('detail', 4000) } };
}
