// REQ-050: what the Agents page and the runner's address share. The rules themselves are in the database (sql/role-agents.sql.tmpl).
export interface AgentRole {
  role: string; label: string; enabled: boolean; has_key: boolean; preview_only: boolean; note: string | null; tools: number; waiting: number | null;
  academy: { sections: number; passed: number; trained: boolean }; done_7d: number; handed_back_7d: number; failed_7d: number;
}
export interface AgentItem {
  id: string; number: string; role: string; source: 'inbox' | 'todo' | 'routine' | 'staff'; title: string; status: 'queued' | 'running' | 'done' | 'handed_back' | 'failed' | 'cancelled';
  outcome: string | null; created_at: string; finished_at: string | null; asked_by: string | null; calls: Array<{ tool: string; state: 'read' | 'preview' | 'done' | 'refused' }> | null;
}
/** One change an agent made (sql/agent-undo.sql.tmpl): what it was before and after, and why it has no undo (`why`), for an Admin. */
export interface AgentChange {
  id: string; at: string; number: string; role: string; tool: string; label: string | null; path: string | null;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null; why: string | null; undone: { at: string; by: string | null } | null;
}
/** `did` is there once the brand has sql/agent-undo.sql.tmpl. */
export interface AgentOverview { admin: boolean; roles: AgentRole[]; items: AgentItem[]; did?: AgentChange[] }

export const STATUS_WORDS: Record<AgentItem['status'], string> = { queued: 'Waiting', running: 'Working', done: 'Done', handed_back: 'Needs a person', failed: 'Failed', cancelled: 'Cancelled' };
export const SOURCE_WORDS: Record<AgentItem['source'], string> = { inbox: 'Someone waited for an answer', todo: 'Open To do', routine: 'Daily check', staff: 'Asked by staff' };

/** One line on where an agent stands: the first thing that is missing, in the order an Admin fixes it. */
export function agentState(r: Pick<AgentRole, 'enabled' | 'has_key' | 'academy'>): string {
  if (!r.has_key) return 'Off: its key is not made yet';
  if (!r.academy.trained) return r.enabled ? 'Paused: it must pass its academy again' : `Off: ${r.academy.passed} of ${r.academy.sections} academy sections passed`;
  return r.enabled ? 'On' : 'Off: ready to switch on';
}

const words = (k: string) => { const s = k.replace(/_/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
/** What an agent's tool did, in words: "Lead status", "Todo close". */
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

const ACTIONS = new Set(['ask', 'cancel', 'retry', 'switch', 'note', 'undo']);
/** The panel's form as the arguments of app.agent_desk_do(staff, action, p). Null for anything the panel does not send. */
export function deskAction(fd: FormData): { action: string; p: Record<string, unknown> } | null {
  const s = (k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max);
  const action = s('action', 20);
  if (!ACTIONS.has(action)) return null;
  if (action === 'cancel' || action === 'retry' || action === 'undo') return { action, p: { id: s('id', 40) } };
  const role = s('role', 40);
  if (action === 'switch') return { action, p: { role, on: s('on', 5) === 'true' } };
  if (action === 'note') return { action, p: { role, note: s('note', 2000) } };
  return { action, p: { role, title: s('title', 200), detail: s('detail', 4000) } };
}
