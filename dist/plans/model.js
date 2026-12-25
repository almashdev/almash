export const PLAN_WORDS = {
    features: { own_domain: 'Your own web address, with its certificate', no_badge: 'No "Powered by" line on your page', own_email_logo: 'Your own logo in the emails we send for you' },
    limits: { items: (n) => (n === null ? 'As many items as you like' : `Up to ${n} items on your page`) },
    free: ['A page on our address']
};
export const planMoney = (cents, currency = 'cad') => new Intl.NumberFormat('en-CA', { style: 'currency', currency: currency.toUpperCase(), currencyDisplay: 'narrowSymbol', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100);
export const planDay = (iso, timeZone = 'America/Toronto') => (iso ? new Intl.DateTimeFormat('en-CA', { dateStyle: 'long', timeZone }).format(new Date(iso)) : '');
/** The lines of a plan's card: what every plan has, its limits, then each feature of the family, had or not. */
export function planLines(plan, all, words = PLAN_WORDS) {
    const features = [...new Set(all.flatMap((p) => p.features))];
    return [
        ...(words.free ?? []).map((text) => ({ text, has: true })),
        ...Object.entries(plan.limits).map(([k, n]) => ({ text: words.limits[k]?.(n) ?? `${k}: ${n ?? 'no limit'}`, has: true })),
        ...features.map((f) => ({ text: words.features[f] ?? f, has: plan.features.includes(f) }))
    ];
}
/** What the person can do on a plan's card now, if anything. */
export function planAction(d, plan) {
    const s = d.subscription;
    if (s?.paying)
        return null;
    if (s && s.plan === plan.key) {
        if (s.source === 'granted')
            return null;
        if (s.status === 'past_due')
            return 'pay';
        return s.cancel_at_period_end ? 'resume' : null;
    }
    if (plan.price_cents === 0)
        return s?.source === 'card' && !s.cancel_at_period_end ? 'cancel' : null;
    return d.on && plan.active ? 'choose' : null;
}
/** One line above the plans when there is something to know. */
export function planNotice(d) {
    const s = d.subscription;
    if (!s)
        return null;
    const name = d.plans.find((p) => p.key === s.plan)?.name ?? s.plan;
    if (s.paying)
        return { tone: 'info', text: 'Your payment is being taken. This page is up to date again in a few minutes.' };
    if (s.status === 'past_due')
        return { tone: 'warn', text: `Your last payment did not go through. ${name} stays on until ${planDay(s.grace_until)}. Pay with another card to keep it.` };
    if (s.source === 'granted')
        return { tone: 'info', text: `${name} is included for you${s.period_end ? ` until ${planDay(s.period_end)}` : ''}.` };
    if (s.cancel_at_period_end)
        return { tone: 'warn', text: `${name} ends on ${planDay(s.period_end)}. Nothing more is charged.` };
    return { tone: 'info', text: `${name} renews on ${planDay(s.period_end)}${d.card?.last4 ? ` from your card ending in ${d.card.last4}` : ''}.` };
}
