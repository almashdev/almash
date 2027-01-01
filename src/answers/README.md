# @almash/kit/answers

One page for each question buyers really ask a search engine or an AI assistant (REQ-152): `/answers` and `/answers/<slug>`.

1. `src/lib/answers.ts`: the list (`AnswerPage[]`), or a function of the settings when a figure can change. Only facts the site already states; a fact we do not have is left out.
2. `src/app/answers/page.tsx` and `src/app/answers/[slug]/page.tsx`: the business's own page frame around `AnswerList` and `AnswerBody` (`@almash/kit/answers/view`), `answerNodes` as structured data, `notFound()` for an unknown slug. Import `@almash/kit/answers/answers.css` once.
3. `answerPaths` in the sitemap, `answerLinks` first in llms.txt, `answerFaq` in llms-full.txt, and a link from the FAQ page.
4. A unit test that expects `answerProblems(SITE, list)` to be empty.

The ten questions of each business are in `docs/seo/found-online.md` of the almash repository. They are asked to ChatGPT, Gemini and Claude every week, so a page answers the question in the words people use.
