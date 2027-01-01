// Answer pages (REQ-152): /answers and /answers/<slug>, one page for each question buyers really ask a search engine or an AI
// assistant. The question is the heading, the true answer comes first, then the facts and the links to act. A business
// brings its words (a list, or a function of its settings); the checks, the structured data and the page body are here.
// Pure: no React, no server code.
import { breadcrumbs, faq, type Node } from '../seo/jsonld.ts';
import { checkMeta } from '../seo/meta.ts';
import { negativeHits } from '../seo/copy-lint.ts';
import type { SiteSeo } from '../seo/config.ts';
import type { FactLink } from '../seo/llms.ts';

export interface AnswerPart { heading: string; text?: string; points?: readonly string[]; steps?: readonly string[] }
export interface AnswerPage {
  slug: string;
  /** The question as a person types it, with its question mark. */
  question: string;
  title: string;
  description: string;
  /** The whole answer in two to four sentences that stand alone: an assistant quotes this part. It names the business. */
  answer: string;
  parts: readonly AnswerPart[];
  /** Where to act. The first one is the button. */
  links: ReadonlyArray<readonly [label: string, href: string]>;
}

export const ANSWERS_PATH = '/answers';
export const answerPath = (a: Pick<AnswerPage, 'slug'>): string => `${ANSWERS_PATH}/${a.slug}`;
export const answerBySlug = (list: readonly AnswerPage[], slug: string): AnswerPage | undefined => list.find((a) => a.slug === slug);
/** The addresses for the sitemap: the list first, then each answer. */
export const answerPaths = (list: readonly AnswerPage[]): string[] => (list.length ? [ANSWERS_PATH, ...list.map(answerPath)] : []);
/** The section for llms.txt and the questions for llms-full.txt. */
export const answerLinks = (list: readonly AnswerPage[]): { title: string; links: FactLink[] } => ({ title: 'Answers', links: list.map((a) => ({ name: a.question, path: answerPath(a), note: a.answer })) });
export const answerFaq = (list: readonly AnswerPage[]): Array<{ question: string; answer: string }> => list.map((a) => ({ question: a.question, answer: a.answer }));

/** The structured data of one answer page: the trail and the question with its answer, exactly as the page shows them. */
export const answerNodes = (c: SiteSeo, a: AnswerPage): Node[] =>
  [breadcrumbs(c, [['Home', '/'], ['Answers', ANSWERS_PATH], [a.question]], answerPath(a)), faq([{ question: a.question, answer: a.answer }])!];

/** What is wrong with a list, in plain words. A business's unit test expects none. */
export function answerProblems(c: Pick<SiteSeo, 'name' | 'titleSuffix'>, list: readonly AnswerPage[]): string[] {
  const out: string[] = [];
  const seen = { slug: new Set<string>(), title: new Set<string>(), description: new Set<string>(), question: new Set<string>() };
  for (const a of list) {
    const say = (m: string) => out.push(`${a.slug}: ${m}`);
    for (const k of Object.keys(seen) as Array<keyof typeof seen>) { const v = a[k].toLowerCase(); if (seen[k].has(v)) say(`another answer has the same ${k}`); seen[k].add(v); }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug)) say('the slug has other characters than a to z, 0 to 9 and single hyphens');
    if (!a.question.endsWith('?')) say('the question has no question mark');
    for (const p of checkMeta(a, c.titleSuffix)) say(p.message);
    const words = a.answer.split(/\s+/).length;
    if (words < 25 || words > 90) say(`the answer is ${words} words; write 25 to 90`);
    if (!a.answer.toLowerCase().includes(c.name.toLowerCase())) say(`the answer does not name ${c.name}`);
    if (!a.parts.length) say('there is nothing under the answer');
    for (const p of a.parts) if (!p.text && !p.points?.length && !p.steps?.length) say(`"${p.heading}" is empty`);
    if (!a.links.length) say('there is no link to act on');
    for (const [label, href] of a.links) if (!label.trim() || !/^(\/(?!\/)|https:\/\/)/.test(href)) say(`the link "${label}" goes nowhere`);
    const text = [a.answer, ...a.parts.flatMap((p) => [p.heading, p.text ?? '', ...(p.points ?? []), ...(p.steps ?? [])])].join(' ');
    if (/[\u2013\u2014]/.test(text)) say('there is a long dash');
    for (const h of negativeHits(text)) say(`"${h.phrase}": ${h.say}`);
  }
  return out;
}
