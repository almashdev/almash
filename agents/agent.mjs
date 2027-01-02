#!/usr/bin/env node
// REQ-067 (from CarmaCars office-agent, REQ-781): the Almash role agents' runner for the office PC. Zero dependencies (Node 20+).
// It calls the Claude Agent SDK on Haiku, billed to the API credits of the owner's plan (REQ-099, key in ALMASH_ANTHROPIC_KEY), through
// the shared sdk-runner.mjs (identical to CarmaCars office-agent/sdk-runner.mjs), with a monthly spend guard. For each role that has a key:
//   1. builds the role's knowledge from the brand repos next to this one (knowledge.mjs) and registers it with the hub (op pack);
//   2. `--academy`: takes the quiz of every business's sections for the role, grades it here (the answers stay in the brand repo),
//      and reports each score (op pass). The hub switches an agent on only when every quiz of every business is passed;
//   3. otherwise: takes the next item (op next), reads the thread through the hub (op thread), starts the agent with the
//      brief, the handbook of every business and the thread, and reports done, hand_back or failed with a note for the thread (op finish).
// The hub's agents have no tool that sends a text, moves money or changes a setting: they read the knowledge folder and write words.
// REQ-050: the agents of the businesses themselves (one for each staff role of each site) run in the same loop: sites.mjs.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildKnowledge } from './knowledge.mjs';
import { ask, DEFAULT_MODEL, nextPeriodStart, torontoDay } from './sdk-runner.mjs';
import { SafeLedger } from './spend.mjs';
import { siteAgents, siteWork, sitePause, siteAcademy, siteLearnDays, siteQuiz, quizBusiness, op as siteOp } from './sites.mjs';
import { post } from './relay.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const HUB = (process.env.ALMASH_HUB ?? 'https://hub.almash.ca').replace(/\/$/, '');
const API_KEY = process.env.ALMASH_ANTHROPIC_KEY ?? '';
const MODEL = process.env.ALMASH_AGENT_MODEL || DEFAULT_MODEL;
const RUN_BUDGET = Number(process.env.ALMASH_RUN_BUDGET_USD ?? 0.15); // one run never spends more than this
const MAX_TURNS = Number(process.env.ALMASH_MAX_TURNS ?? 20);
const MIN_RUN = 0.03; // no run starts with less than this left: it would be cut off and fail
const KEEP = 2 * RUN_BUDGET; // the last run may pass its own cap by a turn: with less than this left of the credit nothing starts
const LEDGER = new SafeLedger(join(process.env.ALMASH_STATE_DIR || HERE, 'spend.json'), { creditUsd: Number(process.env.ALMASH_CREDIT_USD ?? 10), minRunUsd: MIN_RUN, pausePercent: Number(process.env.ALMASH_PAUSE_PERCENT ?? 90), resetDay: Number(process.env.ALMASH_CREDIT_RESET_DAY ?? 1) });
const POLL_MS = Number(process.env.ALMASH_POLL_SECONDS ?? 60) * 1000;
const RUN_LIMIT_MS = Number(process.env.ALMASH_RUN_MINUTES ?? 20) * 60_000;
const BRANDS_ROOT = resolve(process.env.ALMASH_BRANDS_DIR ?? join(HERE, '..', '..'));
const STATE = process.env.ALMASH_STATE_DIR || HERE; // read once: main() clears the environment
const KNOWLEDGE = join(STATE, 'knowledge');
const ROLES = JSON.parse(readFileSync(join(HERE, 'roles.json'), 'utf8'));
const BRANDS = JSON.parse(readFileSync(join(HERE, 'brands.json'), 'utf8')).brands;
const KEYS = Object.fromEntries(Object.keys(ROLES).map((r) => [r, process.env[`ALMASH_KEY_${r.toUpperCase()}`]]).filter(([, k]) => k));
const ONCE = process.argv.includes('--once');
const ACADEMY = process.argv.includes('--academy');
/** The server's health check reads this file (infra/lib/ops.sh): old means the loop stands still. */
const beat = () => { try { writeFileSync(join(STATE, 'alive'), new Date().toISOString()); } catch (e) { log('no heartbeat:', e.message); } };
/** REQ-145: one file for each agent, written while it can take work (reached, switched on, trained, no row of errors). The health check names the business whose file
 *  is old. The first mark comes when an agent is switched on for the first time: before that its silence is no fault. _model holds how many runs in a row got no answer: a refused key or an empty account stops every agent while the loop goes on. */
const mark = (who, text = new Date().toISOString(), onlyNew = false) => {
  const f = join(STATE, 'seen', who);
  try { mkdirSync(join(STATE, 'seen'), { recursive: true }); if (!onlyNew || !existsSync(f)) writeFileSync(f, text); } catch (e) { log('no mark:', e.message); }
};
const marked = (who) => { try { return readFileSync(join(STATE, 'seen', who), 'utf8'); } catch { return ''; } };
let failedRuns = 0;
/** Turns in a row that ended in an error, for each agent: a site that answers "alive" and refuses the work is no agent at work. */
const errors = new Map();
const turn = (who, ok) => errors.set(who, ok ? 0 : (errors.get(who) ?? 0) + 1);
const works = (who) => (errors.get(who) ?? 0) < 3;
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function hub(role, op, args = {}) {
  const j = await post(HUB, KEYS[role], op, args, { agent: `almash-agent/${role}` });
  if (!j.ok) throw new Error(`${op}: ${j.error ?? 'no answer'}`);
  return j;
}

const brief = (role) => ['common.md', `${role}.md`].map((f) => join(HERE, 'briefs', f)).filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('\n\n');

const knowledge = (role) => buildKnowledge({ root: BRANDS_ROOT, brands: BRANDS, role, rolePaths: ROLES[role].paths, outDir: join(KNOWLEDGE, role) });

function system(role, label, note) {
  return [brief(role), note ? `Extra instructions from the Admin for the ${label} agent:\n${note}` : '',
    'YOUR HANDBOOK is in your working folder, one folder for each business: lessons.md (the academy lessons of your role), owner-rules.md and master-spec.md. Search it with Grep and read only the part you need. Where it disagrees with the rules above, the rules above win.'
  ].filter(Boolean).join('\n\n');
}
function prompt(item, thread) {
  return [`ITEM ${item.number} (${item.source}, attempt ${item.attempt})\nTitle: ${item.title}\n${item.detail ?? ''}`,
    thread ? `THREAD (what the hub holds for this caller, as JSON):\n${JSON.stringify(thread).slice(0, 40_000)}` : '',
    'When you are finished, end your answer with exactly one last line: RESULT {"result":"done|hand_back|failed","summary":"what you found and did, or what a person must do, in plain words","note":"the note and the draft reply to write on the thread","business":"the business slug to file a new caller under (leads agent only, else leave out)"}'].filter(Boolean).join('\n\n');
}

/** The month's credit in even parts: what is left until the pause limit, over the days left, times 1.5 so that a busy day has room.
 *  The month's limit itself never moves. */
export function dayCap(st, now = new Date(), resumes = nextPeriodStart(now, 1)) {
  const days = Math.max(1, Math.ceil((resumes - now) / 86_400_000));
  return Math.max(0.05, Math.round((Math.max(0, st.limit - (st.spent - st.today)) / days) * 150) / 100);
}
function spend() {
  LEDGER.dailyUsd = 0;
  LEDGER.dailyUsd = dayCap(LEDGER.status(), new Date(), LEDGER.status().resumes);
  return LEDGER.status();
}
/** What may be taken now (REQ-143: nobody who waits meets a silent agent). Anything; near the day's part who waits and what is urgent; with the
 *  day's part used or the month near its limit, only who waits, out of the part of the credit kept for them; null when the credit itself is used. */
export const dayStep = (st) => (st.credit - st.spent < KEEP ? null : st.paused || st.dayOver ? { waiting: true, max_priority: 2 } : st.dayNear ? { max_priority: 2 } : {});

/** REQ-145: each business has its own part of a day, and together they fit in the month's credit: an eighth for the hub, the rest in even
 *  parts. A new business makes the parts smaller by itself. */
export function dayShares(credit, businesses) {
  const day = credit / 31, hub = day / 8;
  return { hub, ...Object.fromEntries(businesses.map((b) => [b, (day - hub) / businesses.length])) };
}
/** What one business spent today. The hub's roles have no business in their name. */
export const spentBy = (st, biz) => Object.entries(st.roles ?? {}).reduce((n, [role, x]) => n + ((role.includes('_') ? role.slice(0, role.indexOf('_')) : 'hub') === biz ? x.usd : 0), 0);
/** dayStep for one business: with its own part used, only people who wait are served, and the others keep theirs. */
export const shareStep = (st, biz, share) => { const s = dayStep(st); return s && spentBy(st, biz) >= share ? { waiting: true, max_priority: 2 } : s; };

/** Lessons are not paid out of the part kept for people who wait. */
export const noStudy = (st) => Boolean(st.paused || st.dayOver || !dayStep(st));

/** One agent call on the API key, counted in the month's ledger. A run may not spend more than the credit that is left. */
async function claude({ role = '', ...opts }) {
  beat();
  const st = LEDGER.status();
  const budgetUsd = Math.min(RUN_BUDGET, Math.max(0.01, st.credit - st.spent));
  LEDGER.hold(budgetUsd, role); // a stop in the middle of the run counts all of it
  const r = await ask({ apiKey: API_KEY, model: MODEL, budgetUsd, maxTurns: MAX_TURNS, timeoutMs: RUN_LIMIT_MS, ...opts });
  LEDGER.settle(r.cost, new Date(), role);
  failedRuns = r.code === 0 || /^error_max_/.test(r.err) ? 0 : failedRuns + 1; // at its own limit the model did answer
  mark('_model', String(failedRuns));
  if (r.usage) log(role, `run cost $${r.cost.toFixed(4)}, ${r.usage.turns} turns, ${r.usage.input} tokens in, ${r.usage.output} out`);
  return r;
}

/** Tell the hub (REQ-099): it raises one alert for each level and credit period. A failed call is logged and tried again next time. */
const told = new Set();
async function alertSpend(role, level) {
  const st = LEDGER.status();
  const key = `${level}:${st.period}`;
  if (told.has(key)) return;
  try { await hub(role, 'spend', { level, spent: st.spent, credit: st.credit, period: st.period }); told.add(key); log(role, `told the Admin: ${level}, $${st.spent.toFixed(2)} of $${st.credit}`); }
  catch (e) { log(role, 'spend alert failed:', e.message); }
}

const HAND = 'A person must handle this.';
/** Credits near the limit: nothing new is started. Waiting items go to people as hand-backs (the hub shows them). */
async function pausedFor(role, why) {
  for (let i = 0; i < 50; i++) {
    const n = await hub(role, 'next');
    if (!n.item) return;
    await hub(role, 'finish', { id: n.item.id, result: 'hand_back', summary: why });
    log(role, 'handed back', n.item.number, 'to a person');
  }
}

/** The hub's agents read their knowledge folder and nothing else on this machine: a path outside it is refused. */
export function onlyIn(dir) {
  const root = resolve(dir);
  const inside = (p) => { const f = resolve(root, String(p)); return (f === root || f.startsWith(root + sep)) && !String(p).includes('..'); };
  return (tool, input = {}) => [input.file_path, input.path, tool === 'Glob' ? input.pattern : input.glob].every((p) => p === undefined || p === null || inside(p))
    ? null : 'Read only the files of your handbook, in your working folder.';
}

/** The last line: RESULT {...}. Anything else is a failure, never a silent success. */
export function parseResult(out) {
  let text = out;
  try { const j = JSON.parse(out); text = typeof j.result === 'string' ? j.result : out; } catch { /* plain text */ }
  const m = [...String(text).matchAll(/RESULT\s*(\{.*\})\s*$/gm)].pop();
  if (!m) return { result: 'failed', summary: `The agent did not end with a RESULT line. Its last words: ${String(text).slice(-600)}` };
  try {
    const r = JSON.parse(m[1]);
    if (!['done', 'hand_back', 'failed'].includes(r.result)) throw new Error('bad result');
    return { result: r.result, summary: String(r.summary ?? '').slice(0, 3900) || 'No summary given.', note: r.note ? String(r.note).slice(0, 3800) : undefined, business: r.business ? String(r.business).slice(0, 12) : undefined, customer: ['answered', 'no_answer_needed', 'not_answered'].includes(r.customer) ? r.customer : undefined };
  } catch { return { result: 'failed', summary: `The agent's RESULT line could not be read: ${m[1].slice(0, 400)}` }; }
}

export function parseAnswers(out) {
  let text = out;
  try { const j = JSON.parse(out); text = typeof j.result === 'string' ? j.result : out; } catch { /* plain text */ }
  const m = [...String(text).matchAll(/ANSWERS\s*(\{.*\})\s*$/gm)].pop();
  if (!m) return null;
  try { const o = JSON.parse(m[1]); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}

/** The score of one section's quiz: the share of questions answered with the right option, in basis points. */
export function grade(questions, answers) {
  const right = questions.filter((q, i) => Number(answers[String(i + 1)]) === q.answer).length;
  return { right, total: questions.length, bps: questions.length ? Math.round((right / questions.length) * 10000) : 10000 };
}

/** Registers the role's knowledge with the hub (what it must pass) and returns the sections with their quizzes. */
async function register(role) {
  const k = knowledge(role);
  // REQ-102: only the businesses the hub has live are registered and quizzed; a paused one is learned when it goes live
  const live = new Set((await hub(role, 'alive')).businesses ?? []);
  k.sections = k.sections.filter((s) => live.has(s.business));
  if (k.missing.length) log(role, `no academy or docs found for: ${k.missing.join(', ')} (clone those repos next to this one: ${BRANDS_ROOT})`);
  const r = await hub(role, 'pack', { sections: k.sections.map(({ business, section, hash, quiz, title }) => ({ business, section, hash, quiz, title })) });
  log(role, `registered ${r.registered} sections; ${r.ready.passed} of ${r.ready.required} quizzes passed; hub still missing: ${r.ready.missing.join(', ') || 'none'}`);
  return k;
}

async function work(role, share) {
  const st = spend();
  if (st.warn) await alertSpend(role, 'warn');
  if (st.paused) await alertSpend(role, 'pause');
  const step = shareStep(st, 'hub', share);
  if (!step) {
    await pausedFor(role, `Agents are paused: $${st.spent.toFixed(2)} of the $${st.credit} monthly API credit is used. ${HAND} They restart on ${st.resumes.toISOString().slice(0, 10)}, or when the Admin raises ALMASH_CREDIT_USD.`);
    return false;
  }
  const n = await hub(role, 'next', step.waiting ? { waiting: true } : {});
  if (!n.item) return false;
  log(role, 'takes', n.item.number); // the number only: these logs are public
  const dir = mkdtempSync(join(tmpdir(), `almash-${role}-`));
  try {
    const thread = n.item.thread_id ? (await hub(role, 'thread', { id: n.item.id }).catch((e) => ({ thread: { error: e.message } }))).thread : null;
    // the agent's folder is a copy of its knowledge, so it can read the full spec and nothing else
    const run = await claude({ role, system: system(role, n.label, n.note), prompt: prompt(n.item, thread), cwd: join(KNOWLEDGE, role), tools: ['Read', 'Grep', 'Glob'], allowedTools: ['Read', 'Grep', 'Glob'], addDirs: [join(KNOWLEDGE, role)], guard: onlyIn(join(KNOWLEDGE, role)) });
    const res = run.code === 0 ? parseResult(run.out) : { result: 'failed', summary: `The agent stopped (code ${run.code}). ${String(run.err || run.out).slice(-500)}` };
    await hub(role, 'finish', { id: n.item.id, ...res });
    log(role, 'finished', n.item.number, res.result);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return true;
}

/** The academy: for each registered quiz section, the agent answers from the lessons (up to three tries, as a person has). */
async function academy(role, k) {
  const pass = (await hub(role, 'alive')).ready;
  for (const s of k.sections.filter((x) => x.quiz)) {
    const brand = BRANDS.find((b) => b.slug === s.business);
    const lessons = academyLessons(k, s);
    const qs = s.questions.map((q, i) => `${i + 1}. ${q.prompt}\n${q.options.map((o, j) => `   ${j}: ${o}`).join('\n')}`).join('\n');
    let feedback = '';
    for (let tryNo = 1; tryNo <= 3; tryNo++) {
      const dir = mkdtempSync(join(tmpdir(), `almash-academy-${role}-`));
      try {
        const text = `You are taking the ${brand?.name ?? s.business} academy quiz for the ${ROLES[role].title} role. Study the lessons, then answer every question from them. In every question one option is a joke: never choose it.\n\nSECTION: ${s.title}\n\n${lessons}\n\nQUESTIONS (answer with the number of the option):\n${qs}\n${feedback}\nEnd your answer with exactly one last line: ANSWERS {"1":<option>,"2":<option>,...}`;
        if (noStudy(spend())) { log(role, 'academy: the budget of this month is used, the rest waits'); return false; }
        const run = await claude({ role, prompt: text, cwd: dir, timeoutMs: 10 * 60_000, maxTurns: 3 });
        if (run.code !== 0) { log(role, 'academy: the agent stopped:', String(run.err || run.out).slice(-300)); return false; }
        const answers = parseAnswers(run.out);
        if (!answers) { feedback = '\nYour last answer had no ANSWERS line. Give it.\n'; continue; }
        const g = grade(s.questions, answers);
        const r = await hub(role, 'pass', { business: s.business, section: s.section, hash: s.hash, score_bps: g.bps });
        log(role, `${s.business} / ${s.title} try ${tryNo}: ${g.right}/${g.total}${r.passed ? ' passed' : ''}`);
        if (r.passed) break;
        feedback = `\nYour last try scored ${g.right} of ${g.total}. Read each lesson again. These were wrong:\n${s.questions.map((q, i) => (Number(answers[String(i + 1)]) === q.answer ? null : `- ${q.prompt} ${q.explain ?? ''}`)).filter(Boolean).join('\n')}\n`;
        if (tryNo === 3) {
          // CarmaCars REQ-1148 learning (Dec 14): name each missed question, so a lesson that does not teach its answer, or a
          // quiz with two right options, is fixed in the brand's academy rather than retried
          s.questions.forEach((q, i) => { const a = Number(answers[String(i + 1)]); if (a !== q.answer) log(role, `missed: "${q.prompt}" answered ${JSON.stringify(q.options[a] ?? a)}, expected ${JSON.stringify(q.options[q.answer])}`); });
          log(role, `academy: ${s.business} / ${s.title} not passed after three tries, stopping here`); return false;
        }
      } finally { rmSync(dir, { recursive: true, force: true }); }
    }
  }
  const a = (await hub(role, 'alive')).ready;
  log(role, `academy: ${a.passed} of ${a.required} quizzes passed; hub still missing: ${a.missing.join(', ') || 'none'}`);
  return a.passed === a.required && !a.missing.length;
}

/** The lessons of one section, found again in the handbook of its business. */
function academyLessons(k, s) {
  const block = k.handbook.split(/\n(?=## )/).find((b) => b.includes(`(${s.business})`)) ?? '';
  const m = block.split('#### Section: ').find((x) => x.startsWith(s.title));
  return m ? m.slice(s.title.length) : '';
}

const DAY_MS = 86_400_000, SWEEP_MS = 55_000;
const torontoHour = () => Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));

/** Every agent studies what it has not passed yet: at the start, and once a day after that (a changed lesson voids its pass). */
async function trainAll(roles, sites) {
  for (const r of roles) {
    try { const k = await register(r); const p = (await hub(r, 'alive')).ready; if (p.passed < p.required) await academy(r, k); }
    catch (e) { log(r, 'academy error:', e.message); }
  }
  for (const a of sites) {
    const who = `${a.biz} ${a.role}`;
    try {
      const v = await siteOp(a, 'alive');
      log(who, v.enabled ? 'switched on' : 'switched off', `; ${v.tools} tools; academy ${v.academy.passed} of ${v.academy.sections}`);
      if (!v.academy.trained) await siteAcademy(a, { run: (o) => claude({ cwd: tmpdir(), ...o }), answersOf: parseAnswers, log, paused: () => noStudy(spend()) });
    } catch (e) { log(who, 'academy error:', e.message); }
  }
}

/** Every five minutes, beside the work, so a long round or a used credit is not taken for an agent that stopped (the loop has its own heartbeat). */
async function presence(roles, sites) {
  for (const r of roles) { try { const { enabled, ready: p } = await hub(r, 'alive'); if (enabled) mark(`hub-${r}`, undefined, true); if (enabled && !p.missing.length && p.passed >= p.required && works(`hub-${r}`)) mark(`hub-${r}`); } catch { /* its file grows old */ } }
  for (const a of sites) { try { const v = await siteOp(a, 'alive'); if (v.enabled) mark(`${a.biz}-${a.role}`, undefined, true); if (v.enabled && v.academy.trained && works(`${a.biz}-${a.role}`)) mark(`${a.biz}-${a.role}`); } catch { /* its file grows old */ } }
}

/** Once a minute each business queues what waits for its agents. One agent of the business that is switched on asks for it. */
async function sweepSites(sites) {
  const done = new Set();
  for (const a of sites) {
    if (done.has(a.biz)) continue;
    try { const s = await siteOp(a, 'sweep'); done.add(a.biz); if (s.queued) log(a.biz, `${s.queued} items queued`); }
    catch (e) { if (!/switched off/.test(e.message)) log(a.biz, 'sweep failed:', e.message); }
  }
}

async function main() {
  const roles = Object.keys(KEYS), sites = siteAgents();
  if (!API_KEY) { console.error('No API key: set ALMASH_ANTHROPIC_KEY (agents/agent.env.example).'); process.exit(2); }
  // the model's process inherits what is left here: no key of any agent
  for (const k of Object.keys(process.env)) if (/^ALMASH_/.test(k)) delete process.env[k];
  const cut = LEDGER.recover(new Date(), RUN_BUDGET);
  if (cut) log(`the last stop cut a run off: counted at its full budget, $${cut}`);
  if (!roles.length && !sites.length) { console.error('No agent key set (agents/agent.env.example).'); process.exit(2); }
  { const st = spend(); log(`model ${MODEL}; ${roles.length} hub agents, ${sites.length} site agents; used this month $${st.spent.toFixed(2)} of $${st.credit}, pause at $${st.limit.toFixed(2)}; today $${st.today.toFixed(2)} of $${st.dailyCap.toFixed(2)}`); }
  const shares = dayShares(LEDGER.creditUsd, [...new Set(sites.map((a) => a.biz))]);
  log('a day for each:', Object.entries(shares).map(([b, x]) => `${b} $${x.toFixed(3)}`).join(', '));
  if (!ACADEMY && !ONCE) {
    mark('_model', '0');
    void presence(roles, sites);
    setInterval(() => void presence(roles, sites), 5 * 60_000).unref();
  }
  await trainAll(roles, sites);
  if (ACADEMY) return;
  let trained = Date.now(), swept = 0, tested = marked('_tested'), busy = false;
  const reading = new Map(); // business -> its tries today, when the last one was, and whether all is read
  for (;;) {
    beat();
    if (Date.now() - trained > DAY_MS) { trained = Date.now(); await trainAll(roles, sites); }
    if (Date.now() - swept > SWEEP_MS) { swept = Date.now(); await sweepSites(sites); }
    // once a day, by day (who still waits for us from yesterday hears it now): each business reads the days nobody read yet, and one takes the
    // test. A day is marked only when it was read: no money, a stopped run or a site that was down is tried again, 3 times a day, an hour apart
    if (torontoHour() >= 8 && !noStudy(spend())) {
      const today = torontoDay(), all = [...new Set(sites.map((a) => a.biz))];
      const study = (biz) => ({ run: (o) => claude({ cwd: tmpdir(), ...o }), log, may: () => { const st = spend(); return !noStudy(st) && shareStep(st, biz, shares[biz])?.waiting === undefined; } });
      for (const biz of all) {
        const t = reading.get(biz)?.today === today ? reading.get(biz) : { today, tries: 0, at: 0, read: false };
        if (t.read || t.tries >= 3 || Date.now() - t.at < 3_600_000) continue;
        beat(); t.tries++; t.at = Date.now(); reading.set(biz, t);
        try { t.read = await siteLearnDays(sites.filter((a) => a.biz === biz), { ...study(biz), today, last: marked(`_learned.${biz}`), done: (day) => mark(`_learned.${biz}`, day) }); } catch (e) { log(biz, 'learning failed:', e.message); }
      }
      const biz = tested !== today && quizBusiness(all);
      tested = today; mark('_tested', today); // kept over a restart
      if (biz) { try { await siteQuiz(sites.filter((a) => a.biz === biz), study(biz)); } catch (e) { log(biz, 'the test failed:', e.message); } }
    }
    busy = false;
    for (const r of roles) { try { busy = (await work(r, shares.hub)) || busy; turn(`hub-${r}`, true); } catch (e) { turn(`hub-${r}`, false); log(r, 'error:', e.message); } }
    for (const a of sites) {
      const step = shareStep(spend(), a.biz, shares[a.biz]);
      if (!step) { await sitePause(a, { log, why: 'the budget of this month is used, they start again by themselves.' }); continue; }
      try { const w = await siteWork(a, { run: claude, parse: parseResult, log, step });
        turn(`${a.biz}-${a.role}`, true);
        // an agent that must study first, with no budget for lessons now: who waits is told, and a person gets it
        if (w === 'untrained' && noStudy(spend())) await sitePause(a, { log, why: 'they study again when the new month starts.' });
        busy = !['idle', 'untrained'].includes(w) || busy; }
      catch (e) { turn(`${a.biz}-${a.role}`, false); if (!/switched off/.test(e.message)) log(`${a.biz} ${a.role}`, 'error:', e.message); }
    }
    if (ONCE) return;
    if (!busy) await new Promise((ok) => setTimeout(ok, POLL_MS));
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
