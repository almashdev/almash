# Almash role agents (office PC)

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

## Set up (one time, on the office PC)
1. Install Node 20+ and run `npm install` in `agents/`. The plan's API credits work only with an API key from the Console organization linked to the plan: the Owner, Admin or Billing role claims them (Console > Billing), makes a key, and sets a $190 monthly spend limit there as the hard stop. The key goes in `agent.env` as `ALMASH_ANTHROPIC_KEY` (the owner pastes it). Credits do not roll over and requests stop when they run out.
2. Clone `almashdev/almash` and each brand repo next to it (zillions, cleanguys, adrunners, tokenrocket.ca, ajar, boook.ca, buybackprogram.ca), `git pull` each.
3. In the hub, make one staff account per agent (for example "Agent line"), give each a role in the businesses it works for (it reads the shared line like any staff), then Agents > Set up to choose the account, and Make key. Copy `agent.env.example` to `agent.env` and paste the keys.
4. `node --env-file=agent.env agents/agent.mjs --academy` (run again until every quiz passes), then switch each agent on in the hub.
5. `node --env-file=agent.env agents/agent.mjs` keeps running (`--once` for one pass). Start it with the PC (Task Scheduler).

## Limits
- The agents read what the hub holds (the line, notes, matches). There is no Admin connector for the Almash businesses, so they cannot look inside a business's own records.
- Spend guard: `spend.json` counts what each run cost (the SDK's estimate; a run cut off by the time limit counts its full cap). At 75% of the credit the runner tells the hub (one alert per level and credit period, migration 0025); from 90% (`ALMASH_PAUSE_PERCENT`) it tells the hub again (urgent) and starts nothing new and hands each waiting item back to a person with the reason and the restart date. The Console usage page is the bill; keep its spend limit as the hard stop. The model is `ALMASH_AGENT_MODEL` (default `claude-haiku-5-5`).
- Live run on the PC is untested until the PC, the API key and the keys exist.
