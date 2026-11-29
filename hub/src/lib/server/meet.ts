import 'server-only';
import { call, json } from '../db/repo.ts';
import { callsConfig, ticketFor, type CallTicket } from '../../../../packages/kit/src/calls/token.ts';
import type { CallRole } from '../../../../packages/kit/src/calls/adapter.ts';

// In-site calls (0017; kit calls, reference platform 5010): the database decides who joins which room as what
// (app.meet_join, app.meet_guest); this turns that into the media server's short token. Off until the server env has the
// shared Almash LiveKit's address, key and secret (CALLS_PROVIDER=livekit); fake only outside production.
export interface Joined { room: string; kind: string; title: string; meeting_at: string | null; minutes: number; identity: string; name: string; role: CallRole; in_site: boolean; fallback_url: string | null }
export interface Guest { ok: boolean; error?: string; room: string; identity: string; name: string; role: 'guest'; first_name: string; role_title: string; starts_at: string; open: boolean }
export const calls = () => callsConfig((k) => process.env[k]);
export const ticket = (j: { room: string; identity: string; name: string; role: CallRole }): CallTicket => ticketFor(calls(), j);
export const staffJoin = (staff: string, as: Record<string, string>) => call<Joined>('meet_join', staff, json(as));
export const guestJoin = (token: string) => call<Guest>('meet_guest', token);
export const meetEvent = (room: string, identity: string, event: 'joined' | 'seen' | 'left', at?: string) => call('meet_event', json({ room, identity, event, ...(at ? { at } : {}) }));
/** The room the page asks for: the meeting, or an interview by candidate id. */
export function joinAs(raw: unknown): Record<string, string> | null {
  const b = raw as { room?: unknown; candidate_id?: unknown } | null;
  if (b?.room === 'meeting') return { room: 'meeting' };
  if (b?.room === 'interview' && typeof b.candidate_id === 'string' && /^[0-9a-f-]{36}$/.test(b.candidate_id)) return { room: 'interview', candidate_id: b.candidate_id };
  return null;
}
