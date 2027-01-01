import type { Brand } from '../../../../packages/kit/src/comms/brand.ts';
import type { BrandScripts, LiveCall } from '../../../../packages/kit/src/comms/calls.ts';

/** The longest note of a call, in the pop-up and on the server: the result and the next step still fit beside it. */
export const NOTE_MAX = 3500;

/** What GET /api/calls/[id] returns to the pop-up (safe for the browser). */
export interface RecentEvent { id: string; channel: string; direction: string; status: string; at: string; duration: number | null; body: string | null; summary: string[]; voicemail_text: string | null }
export interface PopupData { call: LiveCall; brands: Brand[]; scripts: Record<string, BrandScripts>; staff: string; links: Record<string, string>;
  /** 0018: the caller's last calls and texts with what was said, and the businesses staff filed this unknown caller under */
  recent: RecentEvent[]; filed: string[];
  /** 0057: this person placed the call, and the call-back or next step somebody left open on this caller */
  outgoing: boolean; follow_up: FollowUp | null }
export interface FollowUp { title: string; next_step: string | null; at: string | null; who: string | null }
