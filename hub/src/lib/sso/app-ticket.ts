import { open, seal } from '../crypto/enc.ts';

// The ticket between /internal/v1/sso/app/start and /verify: a sealed (AES-GCM) bundle of the hub session, the business,
// the business's nonce and an expiry. The hub keeps no row for it. It is useless without a right second-step code, and a
// replay needs a fresh code (the code step is single use), so no extra state is needed. 16 to 200 characters of A-Za-z0-9_-.
export const TICKET_SECONDS = 600;
export const MAX_NONCE = 48;
const AAD = 'sso-app-ticket';

export function makeTicket(key: Buffer, p: { sid: string; business: string; nonce: string }, nowMs = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + TICKET_SECONDS;
  return seal(key, `${p.sid.replace(/-/g, '')}|${p.business}|${exp}|${p.nonce}`, AAD).toString('base64url');
}

export function readTicket(key: Buffer, ticket: string, nowMs = Date.now()): { sid: string; business: string; nonce: string } | null {
  if (!/^[A-Za-z0-9_-]{16,200}$/.test(ticket)) return null;
  try {
    const [sid, business, exp, nonce] = open(key, Buffer.from(ticket, 'base64url'), AAD).toString().split('|');
    if (!sid || !business || !exp || !nonce || !/^[0-9a-f]{32}$/.test(sid) || Number(exp) * 1000 < nowMs) return null;
    return { sid: `${sid.slice(0, 8)}-${sid.slice(8, 12)}-${sid.slice(12, 16)}-${sid.slice(16, 20)}-${sid.slice(20)}`, business, nonce };
  } catch { return null; }
}
