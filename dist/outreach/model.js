export const OUTREACH_STATUS = { checking: ['open', 'Page being read'], ready: ['open', 'Ready'], held: ['off', 'Held'], sent: ['on', 'Sent'], replied: ['on', 'Answered'], declined: ['off', 'Said no'],
    published: ['on', 'Published'], bounced: ['bad', 'Came back'], closed: ['off', 'Closed'] };
export function kindStep(d, k) {
    if (k.enabled)
        return 'on';
    if (!d.ready)
        return 'address';
    if (k.needs_story && !d.stories.some((s) => s.is_active))
        return 'story';
    return k.seen ? 'switch on' : 'read';
}
export const STEP_WORDS = { address: 'Set our mailing address, website, and an email address or phone number in the site settings first', story: 'Switch on an article first', read: 'Read the sample letter', 'switch on': 'Read. Ready to switch on', on: 'On' };
export const kindBadge = (k) => (k.enabled ? ['on', 'On'] : k.stopped_reason ? ['bad', 'Stopped'] : ['off', 'Off']);
export const kindLine = (k) => k.stopped_reason ?? `${k.ready} ready, ${k.sent} sent, ${k.replied} answered${k.enabled ? `, up to ${k.daily_max} a day` : ''}`;
export const totals = (d) => ['ready', 'sent', 'replied', 'published'].map((w, i) => [['Ready', 'Sent', 'Answered', 'Published'][i], d.kinds.reduce((n, k) => n + k[w], 0)]);
/** The page shows an address or phone number of another country: an Admin says whether we write to them. */
export const waitsForPerson = (c) => c.status === 'held' && /^A person decides: /.test(c.reason ?? '');
/** The facts of a letter as lines a person can edit: "the words => the page". */
export const factLines = (f) => f.map((x) => `${x.say} => ${x.page}`).join('\n');
export const factsOf = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const at = l.lastIndexOf('=>'); return at < 0 ? { say: l, page: '' } : { say: l.slice(0, at).trim(), page: l.slice(at + 2).trim() }; });
/** Rows for a list of the phone app (its own list screen draws them). Switches and words stay on the website page `url`. */
export function outreachRows(d, url) {
    return [...d.kinds.map((k) => ({ key: k.kind, title: k.label, detail: k.enabled || k.stopped_reason ? kindLine(k) : STEP_WORDS[kindStep(d, k)], badge: kindBadge(k)[1], tone: kindBadge(k)[0], url })),
        ...d.contacts.map((c) => ({ key: c.id, title: c.organization, detail: c.reason ?? [d.kinds.find((k) => k.kind === c.kind)?.label, c.city].filter(Boolean).join(', '), badge: OUTREACH_STATUS[c.status][1], tone: OUTREACH_STATUS[c.status][0], url: `${url}?tab=contacts` }))];
}
