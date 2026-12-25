// What a missed call or a voicemail on the shared line needs, in plain code (0037, from the reference platform's REQ-1357 and
// REQ-1358). The topic comes from the voicemail's words. The text is one of the fixed ones in TEXTS: it names no business, gives no
// price, date or promise, and holds nothing the caller said. The database adds the signature and decides whether it may go at all.
// What the rules do not know gets the plain "a person will get back to you". Pure: missed-reply.test.ts.

export interface MissedCall { id: string; claim: string; voicemail: string | null; /** missed calls from this number in two hours */ calls: number }
export interface MissedPlan { topic: Topic; urgent: boolean; /** the alert's words */ what: string; /** null: nothing automatic may be written */ text: string | null }
export type Topic = 'none' | 'calls' | 'danger' | 'stuck' | 'urgent' | 'legal' | 'sales' | 'payment' | 'complaint' | 'change' | 'job' | 'price' | 'other';

/** Every text a missed caller can get, and when. The Phone page shows this list beside the switch, so whoever turns it on has read them. */
export const TEXTS: Record<Exclude<Topic, 'legal' | 'sales'>, { when: string; text: string }> = {
  none: { when: 'No voicemail', text: 'Sorry we missed your call. Reply here with what you need and we will get back to you.' },
  calls: { when: 'Third call in two hours', text: 'Sorry we keep missing you. Reply here with what you need and we will get back to you as soon as we can.' },
  danger: { when: 'An accident or somebody hurt', text: 'We got your voicemail. If anyone is hurt or in danger, call 911 first. Reply here with where you are and what happened.' },
  stuck: { when: 'Locked out, stranded or nobody came', text: 'We got your voicemail and we are sorry you are waiting. Reply here with where you are and we will get back to you as soon as we can.' },
  urgent: { when: 'They say it is urgent', text: 'We got your voicemail. We will get back to you as soon as we can. You can reply here with the details.' },
  payment: { when: 'A payment, refund or invoice', text: 'We got your voicemail about a payment. A person will check it and get back to you. Please do not send card numbers by text.' },
  complaint: { when: 'A complaint', text: 'We got your voicemail and we are sorry about this. A person will get back to you.' },
  change: { when: 'A change or a cancellation', text: 'We got your voicemail. A person has to confirm any change. Reply here with your booking or order number and what you would like instead.' },
  job: { when: 'Looking for work', text: 'We got your voicemail about a job. A person will get back to you.' },
  price: { when: 'A price or a booking', text: 'We got your voicemail. Reply here with what you need, where and when, and a person will get back to you.' },
  other: { when: 'Anything else', text: 'We got your voicemail. A person will get back to you. You can also reply here.' }
};
const WHAT: Partial<Record<Topic, string>> = {
  danger: 'An accident, or somebody may be hurt', stuck: 'Locked out, stranded or left waiting', urgent: 'They say it is urgent'
};

const DANGER = /\b(accident|crash(ed)?|collision|(on|caught) fire|there'?s a fire|smoke (coming|everywhere)|gas (leak|smell)|smell(s|ing)? (of )?gas|flood(ed|ing)|burst pipe|injur(y|ies|ed)|(is|got|am|are|was|been|someone|somebody) hurt|bleeding|ambulance|police|br(oke|oken|eak)[ -]?in(to)?|robbed|stolen|attacked|not safe|unsafe)\b/;
const STUCK = /\b(lock(ed)? (me |us |myself |ourselves )?out|stranded|stuck (outside|here|at|in|on)|(can'?t|cannot|can not|couldn'?t|unable to) (get|go) (in|inside|into)|((door|gate|lock|lock ?box|key ?box|code|key|fob)( \w+)? (won'?t|doesn'?t|does not|didn'?t|isn'?t|is not) (open|work(ing)?|turn))|no[ -]?shows?|(nobody|no one)( \w+)? (here|came|come|coming|showed|arrived|turned up|has (come|arrived|shown|showed))|(never|didn'?t|did not|hasn'?t|has not|haven'?t|have not|not) (show(ed|n)?( up)?|arrived?|turn(ed)? up)|(standing|waiting|been|i'?m|we'?re|i am|we are) (outside|here waiting)|still waiting (here|outside|for (the|your|my|a|somebody|someone)))\b/;
const URGENT = /\b(emergency|urgent(ly)?)\b/;
/** "not an emergency", "no accident", "nothing urgent" */
const NOT = /\b(not|no|isn'?t|wasn'?t|nothing|without|never)( \w+)?( an?| any| that| really)* (emergency|urgent|accident|police)\b/g;
/** Somebody who acts on law or insurance: a person answers, never a text. */
const LEGAL = /\b(lawyers?|attorney|paralegal|legal (action|department|notice)|law (firm|office)|small claims|(going to|gonna|will|can|could) sue|suing|(insurance|claims?) (adjuster|department|examiner|company)|adjuster|reporter|journalist)\b/;
const SALES = /\b(press (one|two|\d)|google (business )?(listing|verification|profile)|business (loan|funding|line of credit)|merchant (services|cash)|seo (services?|experts?)|duct cleaning|(extended|car|vehicle) warranty|warranty department|credit card processing)\b/;
const NO_TEXT = /\b(do ?n[o']?t|stop|never|no) text(ing|s)?\b/;
const RULES: Array<[Topic, RegExp]> = [
  ['payment', /\b(pay(ment|ing)?|paid|refund(ed)?|charged?|invoice|receipt|deposit|declined|e-?transfer|owe|my bill)\b/],
  ['complaint', /\b(complain\w*|unacceptable|terrible|horrible|awful|disappointed|scam|ridiculous|manager)\b/],
  ['change', /\b(cancel\w*|reschedul\w*|postpone|(change|move|extend) (my|the|our)|running late|be late|another (day|time))\b/],
  ['job', /\b(hiring|interview|resume|position|apply(ing)?|applied|application|work for you|looking for (work|a job))\b/],
  ['price', /\b(price|pricing|quote|estimate|how much|rates?|cost|book(ing)?|available|availability|order(ing)?|rent(al|ing)?|reserv\w+)\b/]
];

export function topicOf(voicemail: string): Topic {
  const v = voicemail.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').replace(NOT, ' ');
  if (DANGER.test(v)) return 'danger';
  if (STUCK.test(v)) return 'stuck';
  if (LEGAL.test(v)) return 'legal';
  if (SALES.test(v)) return 'sales';
  if (URGENT.test(v)) return 'urgent';
  return RULES.find(([, re]) => re.test(v))?.[0] ?? 'other';
}

export function planMissedCall(c: Pick<MissedCall, 'voicemail' | 'calls'>): MissedPlan {
  const vm = c.voicemail?.trim() ?? '';
  const said: Topic = vm ? topicOf(vm) : 'none';
  // a third try in two hours is somebody who needs us now, whatever they said
  const many = c.calls >= 3 && said !== 'sales' && !WHAT[said];
  const topic: Topic = many && said === 'none' ? 'calls' : said;
  const quiet = topic === 'legal' || topic === 'sales' || LEGAL.test(vm.toLowerCase()) || NO_TEXT.test(vm.toLowerCase().replace(/[\u2018\u2019]/g, "'"));
  return { topic, urgent: !!WHAT[topic] || many, what: WHAT[topic] ?? (many ? `They called ${c.calls} times in two hours` : ''),
    text: quiet ? null : TEXTS[topic as keyof typeof TEXTS].text };
}
