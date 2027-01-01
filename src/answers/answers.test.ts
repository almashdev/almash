// REQ-152: the checks that hold every business's answer pages, and what the pages tell search engines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerBySlug, answerFaq, answerLinks, answerNodes, answerPaths, answerProblems, type AnswerPage } from './index.ts';
import type { SiteSeo } from '../seo/config.ts';

const C: SiteSeo = { origin: 'https://brand.example.test', name: 'Brand', titleSuffix: ' | Brand', locale: 'en-CA', defaultImage: '/og' };
const A: AnswerPage = {
  slug: 'who-cleans-windows-in-toronto', question: 'Who cleans windows in Toronto?', title: 'Window Cleaning in Toronto',
  description: 'Brand cleans windows for houses and shops in Toronto. See what a visit covers, how the price is set and how to book a day.',
  answer: 'Brand cleans windows for houses and shops in Toronto. You ask for a price online, get it in writing within one business day, and pick the day. The crew takes photos before and after.',
  parts: [{ heading: 'What a visit covers', points: ['Glass, inside and out', 'Frames and sills'] }], links: [['Get a price', '/quote']]
};

test('a good page has no problems', () => assert.deepEqual(answerProblems(C, [A]), []));

test('each fault is named with its page', () => {
  const bad: AnswerPage = { ...A, slug: 'Bad Slug', question: 'Windows', title: 'Short', answer: 'We do not offer that \u2014 sorry.', parts: [{ heading: 'Empty' }], links: [['', 'quote']] };
  const said = answerProblems(C, [A, bad, { ...A }]).join('\n');
  for (const s of ['Bad Slug: the slug', 'no question mark', 'The title is 5 characters', 'write 25 to 90', 'does not name Brand', '"Empty" is empty', 'goes nowhere', 'long dash', 'do not offer', 'same slug', 'same title', 'same description', 'same question']) assert.match(said, new RegExp(s), s);
});

test('sitemap, llms.txt and structured data say what the page says', () => {
  assert.deepEqual(answerPaths([A]), ['/answers', '/answers/who-cleans-windows-in-toronto']);
  assert.deepEqual(answerPaths([]), []);
  assert.equal(answerLinks([A]).links[0]!.path, '/answers/who-cleans-windows-in-toronto');
  assert.deepEqual(answerFaq([A]), [{ question: A.question, answer: A.answer }]);
  assert.equal(answerBySlug([A], 'nope'), undefined);
  const [trail, qa] = answerNodes(C, A) as [{ itemListElement: Array<{ item: string }> }, { '@type': string; mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> }];
  assert.equal(trail.itemListElement.at(-1)!.item, 'https://brand.example.test/answers/who-cleans-windows-in-toronto');
  assert.equal(qa['@type'], 'FAQPage');
  assert.equal(qa.mainEntity[0]!.acceptedAnswer.text, A.answer);
});
