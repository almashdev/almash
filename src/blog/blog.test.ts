import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lintPost, lintLinks, planLinks, linkBudget, writeNextPost, memoryStore, parseSeed, slugOf, type BlogConfig, type Post } from './index.ts';

const cfg: BlogConfig = {
  brandSlug: 'ex', brandName: 'Example Cleaning', origin: 'https://example.test', basePath: '/notes', cadenceDays: 3,
  personas: [{ id: 'a', byline: 'The Example crew', voice: 'plain and a bit dry' }, { id: 'b', byline: 'Notes desk', voice: 'warm, short sentences' }],
  topics: [{ id: 't1', title: 'How a booking works', brief: 'From request to visit.', tags: ['booking', 'moving'], facts: ['A visit takes 3 hours for a two bedroom home.', 'The crew sends a message 1 hour before.'] },
           { id: 't2', title: 'Second topic', brief: 'Other.', tags: ['other'], facts: [] }],
  targets: [{ key: 'mv', name: 'Example Movers', url: 'https://movers.example.test/', topics: ['moving'], anchors: ['a moving crew in Toronto'] },
            { key: 'rt', name: 'Example Rentals', url: 'https://rent.example.test/', topics: ['rental'], anchors: [] }],
  bannedTerms: ['free leads']
};
const topic = cfg.topics[0]!;

const BODY = `A booking starts with a short form, and that's the whole ask. You tell us the size of the home and when you'd like us there. Nobody phones you to upsell anything.

## What happens after you send it

We read it the same day. If something's unclear we reply with one question, not five. Once the details are settled the visit is on the calendar and you get a message that says when the crew arrives.

Most people don't realise how much of the work is in the planning. A two bedroom home takes 3 hours for a crew of two, and that number is the reason we ask about the size first. It isn't a guess we make up on the day. When a home is bigger the visit is longer, and we say so before anyone turns up.

## The day itself

The crew sends a message 1 hour before. They bring their own supplies, so you don't need to find a bucket. If you're home they'll ask where you'd like them to start, and if you're out they'll let themselves in only when you've said that's fine.

Pets are fine. Stairs are fine. A kitchen that hasn't been touched since Sunday dinner is also fine, though it does mean the oven gets less attention than the counters, which is something we mention rather than hide.

## Afterwards

The note is short on purpose. It lists the rooms, says what got done in each one and flags anything we skipped and why. A skipped shelf with a reason is more useful to you than a promise that everything was perfect, and it gives you something specific to answer if you want us to go back.

You see a short note of what was done and what wasn't. If something was missed you can reply to that note and we'll go back. We'd rather fix a missed corner than argue about it, and most of the time a quick reply sorts it out in a day.

People moving house often ask about timing, and that's where a moving crew such as [Example Movers](https://movers.example.test/) comes in, since the empty-home visit is easiest the day the boxes are gone. We keep that visit separate from the move itself so neither one runs late because of the other. It's a small thing, but it's why the schedule rarely slips.

Nothing here is clever. It's a form, a calendar, a message and a note. The reason it works is that each step is short, so there's very little to go wrong between you asking and us showing up with the buckets. That's really all there is to it, and if we ever add a step we'll say so here first.`;
const PLAIN = BODY.replace('[Example Movers](https://movers.example.test/)', 'Example Movers');
const text = { title: 'How a booking actually works day to day', description: 'What happens between sending the form and the crew leaving: the form, the message, the visit and the note you get afterwards.', bodyMd: BODY };
const ctx = (extra = {}) => ({ cfg, topic, others: [], linkBudget: 2, allowedTargets: ['mv'], ...extra });

test('a good post passes', () => { assert.deepEqual(lintPost(text, ctx()), []); });

test('machine words, dashes, invented numbers, testimonials and PiggyBank fail', () => {
  const bad = { ...text, bodyMd: BODY + '\n\nWe delve into a seamless journey \u2014 for 99 clients. I hired them and highly recommend PiggyBank.' };
  const p = lintPost(bad, ctx()).join('|');
  for (const k of ['delve', 'seamless', 'long dashes', 'numbers not in the facts', 'testimonials', 'PiggyBank']) assert.match(p, new RegExp(k));
});

test('a brand banned term fails', () => { assert.match(lintPost({ ...text, bodyMd: BODY + '\n\nWe sell free leads.' }, ctx()).join('|'), /never writes/); });

test('links: budget, relevance, once per business, descriptive anchor, no link block', () => {
  assert.match(lintPost(text, ctx({ linkBudget: 0 })).join('|'), /may carry 0/);
  assert.match(lintPost(text, ctx({ allowedTargets: [] })).join('|'), /not relevant/);
  const twice = BODY + ' See [movers](https://movers.example.test/) and [a moving crew](https://movers.example.test/a).';
  assert.match(lintLinks(twice, ctx({ linkBudget: 3 })).join('|'), /twice/);
  assert.match(lintLinks(BODY.replace('[Example Movers]', '[click here]'), ctx()).join('|'), /says nothing/);
  assert.match(lintLinks(BODY + '\n\n- [A](https://movers.example.test/a)\n- [B](https://rent.example.test/)\n- [C](https://movers.example.test/c)', ctx({ linkBudget: 3, allowedTargets: ['mv', 'rt'] })).join('|'), /list of links|only links/);
  assert.match(lintLinks(BODY + ' [other](https://elsewhere.test/x)', ctx()).join('|'), /not one of our businesses/);
  const anchorUse = { mv: { 'example movers': 2 } };
  assert.match(lintLinks(BODY, ctx({ anchorUse })).join('|'), /vary it/);
});

test('the plan: some posts get no links, only relevant businesses, never above the cap', () => {
  const budgets = Array.from({ length: 200 }, (_, i) => linkBudget(`ex:t${i}`, cfg));
  assert.ok(budgets.filter((b) => b === 0).length > 40, 'about 30% of posts carry none');
  assert.ok(Math.max(...budgets) <= 3);
  for (let i = 0; i < 50; i++) { const plan = planLinks({ ...topic, id: `x${i}` }, cfg, []); assert.ok(plan.targets.every((t) => t.key === 'mv')); }
  assert.deepEqual(planLinks({ ...topic, tags: ['other'] }, cfg, []).targets, []);
});

test('the pipeline publishes a passing post, waits for the cadence, retries with the problems named', async () => {
  const store = memoryStore();
  const seen: string[] = [];
  let n = 0;
  const ask = async (_s: string, u: string) => {
    seen.push(u); n++;
    return { ok: true as const, json: n === 1 ? { title: text.title, description: text.description, body_md: PLAIN.replace('buckets', 'seamless buckets') } : { title: text.title, description: text.description, body_md: PLAIN } };
  };
  const now = new Date('2026-12-06T12:00:00Z');
  const r = await writeNextPost({ cfg: { ...cfg, maxLinks: 0 }, store, ask, now });
  assert.equal(r.done, 'published');
  assert.match(seen[1]!, /seamless/);
  assert.equal((await store.list({ status: 'published' })).length, 1);
  assert.deepEqual(await writeNextPost({ cfg, store, ask, now: new Date('2026-12-07T12:00:00Z') }), { done: 'waiting', reason: 'cadence' });
});

test('a model failure is a result, nothing is published', async () => {
  const store = memoryStore();
  const r = await writeNextPost({ cfg, store, ask: async () => ({ ok: false, message: 'down' }), now: new Date('2026-12-06T12:00:00Z') });
  assert.equal(r.done, 'failed');
  assert.equal((await store.list()).length, 0);
});

test('a seed file parses and needs its front matter', () => {
  const p: Post = parseSeed('how-a-booking-works', `---\ntitle: "How a booking works"\ndescription: x\ntopic: t1\npersona: a\ntags: booking, moving\ndate: 2026-12-06\n---\nBody [m](https://movers.example.test/).`);
  assert.equal(p.status, 'published'); assert.deepEqual(p.links, ['https://movers.example.test/']); assert.deepEqual(p.tags, ['booking', 'moving']);
  assert.throws(() => parseSeed('x', 'no front matter'));
  assert.equal(slugOf('How a Booking Works, Day to Day!'), 'how-a-booking-works-day-to-day');
});

import { syncSeedTexts, blogTick } from './index.ts';
test('seed texts sync once, keep an unpublished post unpublished, and the tick never throws', async () => {
  const store = memoryStore();
  const file = `---\ntitle: "How a booking works"\ndescription: x\ntopic: t1\npersona: a\ntags: booking\ndate: 2026-12-06\n---\nBody text.`;
  assert.equal(await syncSeedTexts(store, { one: file }), 1);
  assert.equal(await syncSeedTexts(store, { one: file }), 0);
  await store.save({ ...(await store.get('one'))!, status: 'draft' });
  await syncSeedTexts(store, { one: file.replace('Body text.', 'New text.') });
  assert.equal((await store.get('one'))!.status, 'draft');
  const r = await blogTick({ cfg, store, seeds: { bad: 'no front matter' }, ask: async () => ({ ok: false, message: 'x' }) });
  assert.equal(r.write.done, 'error');
});

test('the pages keep their own layout beside the loader, which uses .bl for its mark (REQ-085)', () => {
  const css = readFileSync(new URL('./blog.css', import.meta.url), 'utf8');
  assert.match(css, /\.bl\.bl--index, \.bl\.bl--post \{ display: block;/);
  assert.doesNotMatch(css, /^\.bl \{/m);
});
