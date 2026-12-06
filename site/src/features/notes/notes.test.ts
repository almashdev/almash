import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchorUse, lintPost, parseSeed, planLinks } from '../../../../packages/kit/src/blog/index.ts';
import { NOTES } from './config.ts';
import { NOTE_SEEDS } from './seeds.ts';

// REQ-085: every starting post passes the kit's lint (voice, facts, links) exactly as a pipeline post must.
const posts = Object.entries(NOTE_SEEDS).map(([slug, text]) => parseSeed(slug, text));

test('the starting posts have their own slugs, known topics and voices', () => {
  assert.ok(posts.length >= 5);
  assert.equal(new Set(posts.map((p) => p.slug)).size, posts.length);
  for (const p of posts) {
    assert.ok(NOTES.topics.some((t) => t.id === p.topicId), p.slug);
    assert.ok(NOTES.personas.some((x) => x.id === p.personaId), p.slug);
  }
});
for (const p of posts) {
  test(`${p.slug} passes the lint`, () => {
    const topic = NOTES.topics.find((t) => t.id === p.topicId)!;
    const plan = planLinks(topic, NOTES, []);
    const others = posts.filter((x) => x.slug !== p.slug);
    assert.deepEqual(lintPost({ title: p.title, description: p.description, bodyMd: p.bodyMd }, { cfg: NOTES, topic, others, anchorUse: anchorUse(others, NOTES), linkBudget: plan.budget, allowedTargets: plan.targets.map((t) => t.key) }), []);
  });
}
test('no post names a business Almash keeps out of its blog', () => {
  for (const p of posts) assert.doesNotMatch(p.bodyMd, /piggy\s?bank|carmacars|subcontractor|free leads/i);
});
