# Almash role agents (on the Almash server, REQ-102)

REQ-067, from the CarmaCars agents (REQ-781). The Claude Agent SDK on Haiku, billed to the $200 a month of API credits of the owner's Ultra plan (REQ-099). `sdk-runner.mjs` is the same file as CarmaCars `office-agent/sdk-runner.mjs`: change one, change both. The site's own
model (Ollama) still answers first on every site; these agents only take what it could not, from the **shared Almash line** and from the
hub's **Ask an agent**. CarmaCars and PiggyBank are not covered: they are separate companies.

## What an agent does
Reads the thread of a caller (calls, texts, call summaries, notes) through the hub, answers from the handbook of the business the caller
means, and writes a **note and a draft reply on the thread**. It never sends a text, moves money or changes a setting: a person reads the
draft and sends it. The leads agent may file a new caller under a business. Every run is on the hub's Agents page.

## Training (the same gate as CarmaCars)
For each business the runner builds, from the brand repos cloned next to this one, the lessons and quiz of the academy paths of the role
(`docs/academy`), plus `docs/owner/master-spec.md` and the rules of `docs/owner/requirements.md`. It registers them with the hub, and
`--academy` takes every quiz. The hub lets an Admin switch an agent on only when every quiz of every business is passed with the current
content (a changed lesson voids the pass; a switched-on agent stops taking items until it passes again). A business with no academy is
**handbook only** (its docs are loaded, no quiz) and the hub shows it as such. A business with no docs at all is "not registered": the agent
cannot be switched on until its repo is cloned or its docs exist.
The built knowledge is written to `agents/knowledge/` and is ignored by git: brand docs hold plans.

## Where it runs (REQ-102)
The container `almash-agents` on the Almash server (infra/agents, infra/server/agents.sh); `.github/workflows/agents.yml` runs
status, install, keys, academy, once or stop.
1. install makes each agent's hub staff account and key ON the server (hub 0027) the first time; the keys never leave it.
2. The owner's only step: the Anthropic key (the same one CarmaCars uses, from the Console organization linked to the plan) as the
   repository secret `ALMASH_ANTHROPIC_KEY`, then agents.yml install.
3. The brand repos are public: the container keeps a docs-only copy of each in /state/brands and refreshes it every 6 hours.
4. agents.yml academy until every quiz passes, agents.yml once (the live test), then switch each agent on in the hub.
5. The plan's $200 credit is shared with CarmaCars: these agents pause at 90% of $50 (`ALMASH_CREDIT_USD`).
A PC still works (`node --env-file=agent.env agents/agent.mjs`, with ALMASH_BRANDS_DIR pointing at the clones), but run one place only.

## Limits
- The agents read what the hub holds (the line, notes, matches). There is no Admin connector for the Almash businesses, so they cannot look inside a business's own records.
- Spend guard: `spend.json` counts what each run cost (the SDK's estimate; a run cut off by the time limit counts its full cap). At 75% of the credit the runner tells the hub (one alert per level and credit period, migration 0025); from 90% (`ALMASH_PAUSE_PERCENT`) it tells the hub again (urgent) and starts nothing new and hands each waiting item back to a person with the reason and the restart date. The Console usage page is the bill; keep its spend limit as the hard stop. The model is `ALMASH_AGENT_MODEL` (default `claude-haiku-5-5`).
- Live run on the PC is untested until the PC, the API key and the keys exist.
