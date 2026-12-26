# Kit 0.112.0: six ways a customer was missed, closed for good (REQ-143)

- **They write again while the agent works.** The conversation is read once more at the moment of sending. When they wrote since, the answer is refused, the agent reads again and answers everything. An item closed as "they only said thanks" comes back when more words arrive.
- **"A person will reply" is no answer.** It held already (kit 0.109.1); a test now says so here too.
- **Money of their own order.** An amount about "your total, balance, deposit, booking" is one of their order's amounts, never one of a price list or our facts. "Paid" and "you owe" need the order open in this run and may not say the opposite of it.
- **Near the spend limit.** Everybody who waits is still served until the credit itself is used; daily checks and To dos stop first. The $10 never moves.
- **The same refund twice.** Asking again for the same amount on the same payment or order is refused while the first one waits or is on its way, and for ten minutes after it.
- **Our own outgoing call** that nobody picked up is no missed call of theirs (`src/comms/quo.ts`).

A brand takes it with `sql/six-misses.sql.tmpl` after `answer-order`, and `sql/refund-once.sql.tmpl` where it has `app.refund_ask`. Test: `src/sql/tests/62_six_misses.sql`.
