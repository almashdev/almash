// REQ-050: what the Agents page and the runner's address share. The rules themselves are in the database (sql/role-agents.sql.tmpl).
export interface AgentRole {
  role: string; label: string; enabled: boolean; has_key: boolean; preview_only: boolean; note: string | null; tools: number; waiting: number | null;
  academy: { sections: number; passed: number; trained: boolean }; done_7d: number; handed_back_7d: number; failed_7d: number;
}
export interface AgentItem {
  id: string; number: string; role: string; source: 'inbox' | 'todo' | 'routine' | 'staff'; title: string; status: 'queued' | 'running' | 'done' | 'handed_back' | 'failed' | 'cancelled';
  outcome: string | null; created_at: string; finished_at: string | null; asked_by: string | null; calls: Array<{ tool: string; state: 'read' | 'preview' | 'done' | 'refused' }> | null;
}
export interface AgentOverview { admin: boolean; roles: AgentRole[]; items: AgentItem[] }

export const STATUS_WORDS: Record<AgentItem['status'], string> = { queued: 'Waiting', running: 'Working', done: 'Done', handed_back: 'Needs a person', failed: 'Failed', cancelled: 'Cancelled' };
export const SOURCE_WORDS: Record<AgentItem['source'], string> = { inbox: 'Someone waited for an answer', todo: 'Open To do', routine: 'Daily check', staff: 'Asked by staff' };

/** One line on where an agent stands: the first thing that is missing, in the order an Admin fixes it. */
export function agentState(r: Pick<AgentRole, 'enabled' | 'has_key' | 'academy'>): string {
  if (!r.has_key) return 'Off: its key is not made yet';
  if (!r.academy.trained) return r.enabled ? 'Paused: it must pass its academy again' : `Off: ${r.academy.passed} of ${r.academy.sections} academy sections passed`;
  return r.enabled ? 'On' : 'Off: ready to switch on';
}

const ACTIONS = new Set(['ask', 'cancel', 'retry', 'switch', 'note']);
/** The panel's form as the arguments of app.agent_desk_do(staff, action, p). Null for anything the panel does not send. */
export function deskAction(fd: FormData): { action: string; p: Record<string, unknown> } | null {
  const s = (k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max);
  const action = s('action', 20);
  if (!ACTIONS.has(action)) return null;
  if (action === 'cancel' || action === 'retry') return { action, p: { id: s('id', 40) } };
  const role = s('role', 40);
  if (action === 'switch') return { action, p: { role, on: s('on', 5) === 'true' } };
  if (action === 'note') return { action, p: { role, note: s('note', 2000) } };
  return { action, p: { role, title: s('title', 200), detail: s('detail', 4000) } };
}
