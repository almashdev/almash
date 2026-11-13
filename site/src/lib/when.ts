// Times as staff read them: Toronto time, short.
const F = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const when = (iso: string | null | undefined): string => (iso ? F.format(new Date(iso)) : '');
export const label = (s: string | null | undefined): string => (s ?? '').replace(/_/g, ' ');
