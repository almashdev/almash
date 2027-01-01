// Answer pages (REQ-152): /answers and /answers/<slug>, one page for each question buyers really ask a search engine or an AI
// assistant. The question is the heading, the true answer comes first, then the facts and the links to act. A business
// brings its words (a list, or a function of its settings); the checks, the structured data and the page body are here.
// Pure: no React, no server code.
import { breadcrumbs, faq } from "../seo/jsonld.js";
import { checkMeta } from "../seo/meta.js";
import { negativeHits } from "../seo/copy-lint.js";
export const ANSWERS_PATH = '/answers';
export const answerPath = (a) => `${ANSWERS_PATH}/${a.slug}`;
export const answerBySlug = (list, slug) => list.find((a) => a.slug === slug);
/** The addresses for the sitemap: the list first, then each answer. */
export const answerPaths = (list) => (list.length ? [ANSWERS_PATH, ...list.map(answerPath)] : []);
/** The section for llms.txt and the questions for llms-full.txt. */
export const answerLinks = (list) => ({ title: 'Answers', links: list.map((a) => ({ name: a.question, path: answerPath(a), note: a.answer })) });
export const answerFaq = (list) => list.map((a) => ({ question: a.question, answer: a.answer }));
/** The structured data of one answer page: the trail and the question with its answer, exactly as the page shows them. */
export const answerNodes = (c, a) => [breadcrumbs(c, [['Home', '/'], ['Answers', ANSWERS_PATH], [a.question]], answerPath(a)), faq([{ question: a.question, answer: a.answer }])];
/** What is wrong with a list, in plain words. A business's unit test expects none. */
export function answerProblems(c, list) {
    const out = [];
    const seen = { slug: new Set(), title: new Set(), description: new Set(), question: new Set() };
    for (const a of list) {
        const say = (m) => out.push(`${a.slug}: ${m}`);
        for (const k of Object.keys(seen)) {
            const v = a[k].toLowerCase();
            if (seen[k].has(v))
                say(`another answer has the same ${k}`);
            seen[k].add(v);
        }
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug))
            say('the slug has other characters than a to z, 0 to 9 and single hyphens');
        if (!a.question.endsWith('?'))
            say('the question has no question mark');
        for (const p of checkMeta(a, c.titleSuffix))
            say(p.message);
        const words = a.answer.split(/\s+/).length;
        if (words < 25 || words > 90)
            say(`the answer is ${words} words; write 25 to 90`);
        if (!a.answer.toLowerCase().includes(c.name.toLowerCase()))
            say(`the answer does not name ${c.name}`);
        if (!a.parts.length)
            say('there is nothing under the answer');
        for (const p of a.parts)
            if (!p.text && !p.points?.length && !p.steps?.length)
                say(`"${p.heading}" is empty`);
        if (!a.links.length)
            say('there is no link to act on');
        for (const [label, href] of a.links)
            if (!label.trim() || !/^(\/(?!\/)|https:\/\/)/.test(href))
                say(`the link "${label}" goes nowhere`);
        const text = [a.answer, ...a.parts.flatMap((p) => [p.heading, p.text ?? '', ...(p.points ?? []), ...(p.steps ?? [])])].join(' ');
        if (/[\u2013\u2014]/.test(text))
            say('there is a long dash');
        for (const h of negativeHits(text))
            say(`"${h.phrase}": ${h.say}`);
    }
    return out;
}
