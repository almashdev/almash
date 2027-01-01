# @almash/kit/chat: AI live chat core (stage 1)

From CarmaCars `web/src/features/chat` (agent, guardrails, reply-path) and `integrations/ai/ollama.ts`, made brand-neutral.

Wire it: write a `BrandChat` (facts, allowed amounts, FAQs, tools that read your database, a `lead` hook), then
`runAgent(brand, localModel({ base: env.LLM_URL, model, schema: STEP_SCHEMA }), input)`. On a result with no `reply`,
use `handoffFor(result)` to get the staff note and hand the thread to a person.

Rules the core enforces: the reply may only repeat amounts tools or settings gave; no promises, discounts, legal advice or
blocked words; escalation words go to a person with no model call; every model failure is a hand-over with a staff note.
No model is needed (see below); a model, where a brand keeps one, goes through @almash/kit/ai (paid API first, no Claude or Gemini API).

Database: apply `sql/chat.sql.tmpl` after platform and alerts (`app.chat_*`, staff-only notes, hand-over alerts, auto close job `app.job_chat_auto_close`, call it from the minute tick).
Routes: the visitor route calls `visitorAction(deps, body)` and the staff route `staffAction(db, staffId, body)` (server.ts).
UI: `<ChatWidget brand=... />` from `@almash/kit/chat/widget` on public pages, `<ChatInbox />` from `@almash/kit/chat/inbox` on the staff chat page, `@almash/kit/chat/chat.css` once.
Brand work left to each business: its `BrandChat` (facts, tools, FAQs, lead hook), the two routes, the page, the `chat` role alert routing, e2e at 375 and 1440.

## Rules instead of a model (kit 0.15.0, REQ-086)
Run a chat turn with `rulesAgent(brand, input)` instead of `runAgent(brand, localModel(...), input)`. Order: escalation words (person, complaint, payment...), then the brand's FAQ entries, then the planner in `rules.ts` (greeting, thanks, capture a name and a way to reach the visitor and start the request, ask for what is missing). Anything else is handed to a person. No model, so no timeout, no key, no cost. Brands that need a price or availability answer add `faqs` and `tools`; the planner never states an amount itself.
`localModel` stays exported for a brand that still wants a model; it is not wired anywhere.

## Code, then the website's AI, then the agents, then a person (kit 0.111.0, REQ-142)
Apply `sql/answer-order.sql.tmpl` (after agents-always-answer, `patch-fn.sql.tmpl` in front) and call `codeThenAi(brand, siteAi, input)` where the brand called `rulesAgent(brand, input)`. `siteAi` is `siteAiOf(env, refuse, aiSpend)` from `@almash/kit/ai`, with `refuse` = the brand's `app.site_words_error`; it is null when the brand has no AI key. 
The AI answers only what no rule understood. It names the numbers of the facts it used, code compares every number, date, link and thing in the answer with those facts, a second short call checks that they prove it (a refused answer gets one more try), then the chat's checks and the database's money and promise check read it. One step takes at most 20 seconds. Without an answer the chat goes to the agents and then to a person, as before; `meta.site_ai` says why.
While a chat waits: `known: (st, text) => siteAnswer(brand, siteAi, { text, history: st.history, waits: true })`. For a request form, an email or a message in an account see `src/agents/README.md`.

## A message with two questions (kit 0.121.11, REQ-142)
`questionsIn(text)` (parts.ts) finds each question of a message. `codeThenAi` answers each one: code first, then the website's AI. What is still open goes on to an agent: the result then has a `reply` and a `handoff`, and `visitorAction` shows the answer, says that the rest comes, and puts the chat on the waiting list. Our question for a name and an email never replaces an answer. A form or an email is answered by code only when every question of it is. A site with its own chat code calls `answerEach(text, one)` and hands the chat on when `open` is not empty. An email address or a phone number typed while a chat waits is kept as the place the answer goes to.

## Instant reply (kit 0.40.0, REQ-103; CarmaCars REQ-1145)
A payment or problem question goes to a person and the visitor reads a fixed line at once (`ESCALATION_HOLD`) when they left an email or phone, so the chat never sits silent. A brand answers each topic in its own voice with `BrandChat.hold` (`{ payment, problem, insurance, ... }`), and adds the topics only it has (insurance, a deposit, a missed visit) as patterns in `escalate`. The line is fixed text: no amount, no promise, no contact. Staff are alerted either way. No SQL change (`app.chat_handoff` already takes the message).

## A waiting chat still answers (kit 0.50.0, REQ-103; reference platform REQ-1145)
Apply `sql/chat-waiting.sql.tmpl` (after chat and reply-watch) and add one line to `VisitorDeps`: `known: (st, text) => knownAnswer(brand, { history: st.history, text })`. While a chat waits for a person, a question one of the brand's FAQ entries answers gets that answer at once, ending with `WAITING_TAIL`; the chat keeps waiting, stays on the staff list and in the reply watch. Escalation words and the visitor's own case ("why was I charged") are left to the person. A bare "ok thanks" needs no reply and opens nothing.

## Reply by email when the visitor has left

`StaffDb.away` (optional): `staffAction` calls it after a staff reply when the visitor is off the page and left an email. The brand queues its own `chat_reply` template with `once` as the send key (one email per 10 minutes). Web and app inboxes both go through `staffAction`, so both send it.

## Cards and buttons in the chat (REQ-136)
`cards.ts`, `sql/chat-cards.sql.tmpl` (after chat and chat-waiting). Three parts for a business:
Apply the migration before `items` is set: without it the words show and the cards do not.
1. `BrandChat.items({ text, page, item, liked, passed })` answers with items from its own database when the message asks for some, else null. Give `reply` as a function of the cards still shown, so the words never name one the visitor turned down, and put every amount the words state in `cents`. Leave the ids in `passed` out of the query, so others take their place. Escalation words, a quote or booking wish, the visitor's own order, a message with an email or a number in it, and "I am interested in ..." never reach it.
`browseWords(text)` gives the words to look for ([] for "what do you have?", null when the message asks for no items) and `matching(rows, words, of)` picks from a short list.
2. `ChatDb.taste: (token, p) => app.chat_taste_set(token, p)`. Without it the cards have no "I like it" and no "Not for me".
3. `VisitorDeps.choices(page)`: the buttons under the greeting.
Pass `liked` and `passed` on when `answer` builds the agent input (`{ ...st, text }` does). Staff see the likes above the thread. Give a card only what every visitor may see: no lister's name, no address, no price a role may not read.

In a phone app: `useVisitorChat` (`chat/use-visitor-chat`) holds the whole conversation and `ChatTalk` (`native-app/ChatTalk`) draws it: the talk with its cards, and the box to write in above the keyboard. The app gives it one request to its chat address, a place to keep the secret, a visitor id and `onOpen`, which opens an item's page in the app. An app with its own chat page can use `useChatUi`, `ChatCards` and `ChatChoices` alone.

## The number on Live chat

`sql/alert-seen.sql.tmpl`: a chat any staff member opened counts for nobody (`app.chat_unread()`, also `unread` in `counts`), and its alerts are read for everybody. The list still says "Waiting for a person" or "Needs a reply" until somebody answers.

## The chat speaks first

`<ChatWidget nudges={(path) => lines} page={path} />`: up to four lines in a visit, each about the page (`nudge-plan.ts` has the waits and the pages where it stays silent). Write lines that stand on their own and promise nothing, such as "Tell us your days and we help you choose.": the agent sees only what the visitor answers. A site with its own chat box uses `ChatNudge` from `@almash/kit/chat/nudge`.
