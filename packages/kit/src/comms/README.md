# @almash/kit/comms
The shared phone line. All Almash businesses except CarmaCars share ONE number, so the BRAND is a first-class field on calls, texts, threads, leads and notes.
- `brand.ts`: `Brand` (greetings, signature, opt-out line, menu digit) and `resolveBrand`: the caller's menu choice, then a tracked source from the last 30 minutes, then history from the last 90 days (flags `ambiguous` and lists the other brands), then the staff pick, else unknown.
- `calls.ts`: the call pop-up model (`LiveCall` with brand and how it was resolved, brand badge, brand greeting, brand scripts, notes by brand with other brands' notes hidden), `ringList` (on-duty staff who work the brand), `missedCallText` (once a day per number and brand, signed as the brand, never to an opted-out thread, never in quiet hours).
- `messages.ts`: threads are per phone number and brand; STOP applies only to the brand replied to; signatures and opt-out lines per brand; shared inbox filter and unread counts per brand.
- `quo.ts`: verifies the Quo webhook on the raw body and normalises call and message events.
- `sms.ts`: Twilio-compatible send, E.164, fake.
Wire up:
- sql/telephony.sql.tmpl, one `app.brand` row per brand the business answers for, scripts in `app.call_script`.
- `/api/webhooks/quo`: verify, `parseQuo`, resolve the brand (menu digit from the event, `app.phone_source`, history from threads, leads, orders), upsert the thread with `app.phone_thread_for`, store the call or message, bump the live topic `calls`.
- The pop-up polls `LiveCall[]` (`CALLER_POLL_MS`) and a one-tap brand switch writes the staff choice.
- Texts always go through `composeText` and `maySend`; the minute tick sends missed-call follow-ups.
- Lead forms pass `brand` to `cleanLead`; visitor events carry `brand` for `intentScoreByBrand`.
