# @almash/kit/chat: AI live chat core (stage 1)

From CarmaCars `web/src/features/chat` (agent, guardrails, reply-path) and `integrations/ai/ollama.ts`, made brand-neutral.

Wire it: write a `BrandChat` (facts, allowed amounts, FAQs, tools that read your database, a `lead` hook), then
`runAgent(brand, localModel({ base: env.LLM_URL, model, schema: STEP_SCHEMA }), input)`. On a result with no `reply`,
use `handoffFor(result)` to get the staff note and hand the thread to a person.

Rules the core enforces: the reply may only repeat amounts tools or settings gave; no promises, discounts, legal advice or
blocked words; escalation words go to a person with no model call; every model failure is a hand-over with a staff note.
The model is the server's own (Ollama). No Workers AI, no Claude or Gemini API.

Stage 2 (next kit tag): `sql/chat.sql.tmpl` (threads, messages, staff note, hand-back), the visitor widget and the staff inbox.
