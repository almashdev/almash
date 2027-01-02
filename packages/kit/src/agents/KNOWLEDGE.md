# What our people tell customers (sql/agents-knowledge.sql.tmpl)

When a person of the team answers a customer, every agent and the website's AI can give that answer from then on. Once a day (after 8:00 Toronto time) one model run of a business reads the conversations of the day before. The site checks each line and keeps it: two of three words of the answer, and every number, place and day, must be in our person's messages of that conversation, never only in the customer's; no price, favour, promise, code or name. Nothing leaves the list by itself. Only an Admin takes a line away, and then it stays away.

1. Migration: `patch-fn.sql.tmpl`, then `agents-knowledge.sql.tmpl`, after `agents-learn` (and after five-agents, agents-words, agents-waiting and agents-supply where the brand has them, before agents-calls).
2. Placeholders: `{{STAFF_TABLE}}` as in learn; `{{TIMEZONE}}`; `{{QUIZ_ROLE}}` the role key of the agent that takes the test (the one customers write to); `{{AGENTS_URL}}` the Admin's Agents page.
3. Hooks, replaced in the same migration (`create or replace`, same signature, grants stay):
   - `app._agent_talk(timestamptz)`, from agents-learn: every message of a person and of ours, keys `chat:`, `lead:`, `in:`, `mail:`, `text:`. Check that `ref` is the id the agents' items use.
   - `app._agent_tokens()` returns (token, about, value): each price and number of the settings an answer may name, in words a customer reads: ('deposit', 'the deposit', '$200'). Null when it is not set. None of them: no line can hold a price.
   - `app._agent_site_said(timestamptz)` returns (ref, at, body): what the website's own code and AI wrote, when `_agent_talk` leaves it out.
4. Website: read `select app.site_knowledge()` where the brand builds its `BrandChat`, cached with the other facts, and pass it as `known`. The agents use a line from the team at once; the website says it only after an Admin pressed Yes on the Agents page (an Admin's own line: at once). At most once a week one To do (`knowledge_new:<date>`) asks for all new lines together.
5. Agents page: nothing to wire when the brand uses `AgentsPanel` with `deskAction`. A native app shows `overview.knowledge` and sends `know_add`, `know_on` (Yes), `know_off` (No). A row with `asks: true` waits for that answer.
6. Runner: nothing to set. A day it could not read (no money, site down) is read later, at most 3 days back. A site without this migration keeps the older rules from agents-learn.
7. Brand tests: add `app.agent_knowledge` and `app.agent_review` to the lists of tables that the security tests pin, and `site_knowledge` where the callable functions are pinned.

Two answers that differ make one To do for an Admin (`knowledge_clash:<id>`); the old one stays in use until they pick. A customer who still waits since yesterday gets one agent run (at most 5 a day, between 8:00 and 20:00). On weekdays one business takes the test: 10 questions, and a wrong answer is asked again the next time.

A figure from the list may stand in a message when an Admin wrote the line or it comes from a setting. The checks on money, promises and "a person will answer" are the same as before.
