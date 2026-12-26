// How well the website's AI (packages/kit/src/chat/site-ai.ts, REQ-142) answers ordinary questions with the real model: for each brand
// its own facts, questions the facts answer (true) and questions they do not (false: it must stay silent). Public text only, no customer.
import { readFileSync } from 'node:fs';
import { aiChat } from '../packages/kit/src/ai/index.ts';
import { askSiteAi } from '../packages/kit/src/chat/site-ai.ts';
import { amountsIn, percentsIn } from '../packages/kit/src/chat/guardrails.ts';

const here = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const all = JSON.parse(here('./questions.json'));
let good = 0, silent = 0, wrong = 0, total = 0;
for (const [brand, { about, ask }] of Object.entries(all)) {
  const facts = here(`./${brand}.txt`);
  const b = { brand, about, facts: () => facts, allowed: () => ({ cents: amountsIn(facts), percents: percentsIn(facts) }), tools: {}, lead: async () => ({ ok: false }) };
  const ai = { ask: (c, ms) => aiChat(process.env, c, { timeoutMs: ms }), refuse: async () => null };
  console.log(`== ${brand}`);
  for (const [text, known] of ask) {
    const t0 = Date.now(), r = await askSiteAi(b, ai, { text, history: [] });
    total++;
    if (r.ok === known) good++; else if (known) silent++; else wrong++;
    console.log(`${r.ok === known ? 'ok  ' : known ? 'MISS' : 'LOOK'} ${((Date.now() - t0) / 1000).toFixed(1)}s ${text} => ${r.ok ? r.reply : `(${r.why})`}`);
  }
}
console.log(`site AI: ${good} of ${total} as expected, ${silent} silent on a known answer, ${wrong} answered where the facts say nothing (read those)`);
