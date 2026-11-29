import { dayClockTo } from '@kit/time/clock.ts';

// Times as staff read them: Toronto time, short ("Nov 8, 3:05 p.m."). Written with the kit clock (Intl's numbers, our
// words), so the server and every browser write the same text and a page never fails to hydrate on a time (ported from
// CarmaCars Release 46).
export const when = (iso: string | null | undefined): string => (iso ? dayClockTo(iso) : '');
export const label = (s: string | null | undefined): string => (s ?? '').replace(/_/g, ' ');
