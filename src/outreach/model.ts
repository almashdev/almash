// Letters to the press and to businesses (REQ-162): what app.outreach_read answers, and the words and rows the page and the phone app show.
export interface OutreachFact { say: string; page: string }
export interface OutreachLetter { subject: string; body: string }
export interface OutreachSample { organization: string; letter: OutreachLetter; follow_up: OutreachLetter; footer: { name: string | null; legal_name: string | null; address: string | null; /** our website */ site: string | null; /** our email address, phone number, or both */ reach: string | null; /** the line in a letter to the United States */ us_notice: string | null; reason: string } }
export interface OutreachKind { kind: string; label: string; enabled: boolean; stopped_reason: string | null; daily_max: number; agent: string; who: string; /** our own first lines */ openings: string[]; needs_story: boolean; subject: string; letter: string; follow_up: string;
  facts: OutreachFact[]; seen: boolean; /** says which words the sample shows */ words: string; sample: OutreachSample; ready: number; sent: number; replied: number; published: number }
export interface OutreachStory { slug: string; title: string; pitch: string; article: string; sources: string[]; good_until: string; is_active: boolean }
export type OutreachStatus = 'checking' | 'ready' | 'held' | 'sent' | 'replied' | 'declined' | 'published' | 'bounced' | 'closed';
export interface OutreachContact { id: string; kind: string; organization: string; person: string | null; city: string | null; email: string; page_url: string; status: OutreachStatus; reason: string | null;
  sent_at: string | null; replied_at: string | null; published_url: string | null; note: string | null }
export interface OutreachData { /** our name, website, mailing address, and an email address or phone number are set */ ready: boolean; settings: { total_max: number; opens: string; closes: string; closed_days: string[] }; kinds: OutreachKind[]; stories: OutreachStory[]; contacts: OutreachContact[] }

export type Tone = 'on' | 'off' | 'bad' | 'open';
export const OUTREACH_STATUS: Record<OutreachStatus, [Tone, string]> = { checking: ['open', 'Page being read'], ready: ['open', 'Ready'], held: ['off', 'Held'], sent: ['on', 'Sent'], replied: ['on', 'Answered'], declined: ['off', 'Said no'],
  published: ['on', 'Published'], bounced: ['bad', 'Came back'], closed: ['off', 'Closed'] };

/** What a kind waits for, in the order an Admin does it: our address, the sample, the switch. */
export type KindStep = 'address' | 'story' | 'read' | 'switch on' | 'on';
export function kindStep(d: Pick<OutreachData, 'ready' | 'stories'>, k: OutreachKind): KindStep {
  if (k.enabled) return 'on';
  if (!d.ready) return 'address';
  if (k.needs_story && !d.stories.some((s) => s.is_active)) return 'story';
  return k.seen ? 'switch on' : 'read';
}
export const STEP_WORDS: Record<KindStep, string> = { address: 'Set our mailing address, website, and an email address or phone number in the site settings first', story: 'Switch on an article first', read: 'Read the sample letter', 'switch on': 'Read. Ready to switch on', on: 'On' };
export const kindBadge = (k: OutreachKind): [Tone, string] => (k.enabled ? ['on', 'On'] : k.stopped_reason ? ['bad', 'Stopped'] : ['off', 'Off']);
export const kindLine = (k: OutreachKind): string => k.stopped_reason ?? `${k.ready} ready, ${k.sent} sent, ${k.replied} answered${k.enabled ? `, up to ${k.daily_max} a day` : ''}`;
export const totals = (d: OutreachData): Array<[string, number]> => (['ready', 'sent', 'replied', 'published'] as const).map((w, i) => [['Ready', 'Sent', 'Answered', 'Published'][i]!, d.kinds.reduce((n, k) => n + k[w], 0)]);

/** The page shows an address or phone number of another country: an Admin says whether we write to them. */
export const waitsForPerson = (c: Pick<OutreachContact, 'status' | 'reason'>): boolean => c.status === 'held' && /^A person decides: /.test(c.reason ?? '');

/** The facts of a letter as lines a person can edit: "the words => the page". */
export const factLines = (f: OutreachFact[]): string => f.map((x) => `${x.say} => ${x.page}`).join('\n');
export const factsOf = (text: string): OutreachFact[] => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const at = l.lastIndexOf('=>'); return at < 0 ? { say: l, page: '' } : { say: l.slice(0, at).trim(), page: l.slice(at + 2).trim() }; });

/** Rows for a list of the phone app (its own list screen draws them). Switches and words stay on the website page `url`. */
export function outreachRows(d: OutreachData, url: string): Array<{ key: string; title: string; detail: string; badge: string; tone: Tone; url: string }> {
  return [...d.kinds.map((k) => ({ key: k.kind, title: k.label, detail: k.enabled || k.stopped_reason ? kindLine(k) : STEP_WORDS[kindStep(d, k)], badge: kindBadge(k)[1], tone: kindBadge(k)[0], url })),
    ...d.contacts.map((c) => ({ key: c.id, title: c.organization, detail: c.reason ?? [d.kinds.find((k) => k.kind === c.kind)?.label, c.city].filter(Boolean).join(', '), badge: OUTREACH_STATUS[c.status][1], tone: OUTREACH_STATUS[c.status][0], url: `${url}?tab=contacts` }))];
}
