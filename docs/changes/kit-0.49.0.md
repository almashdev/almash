# Kit 0.49.0: confirmations in the pill, job errors that say what failed (REQ-095, REQ-049)

- `@almash/kit/ui/said`: `Said` and `SaidOnce` put a form's confirmation in the one notification pill. Refusals and long answers stay on the page. Each brand's shared form component uses it, so no page changes.
- The minute tick and self-healing report a failed job as its error class plus its message, with addresses, numbers, link queries and keys masked. Before, only the class was kept, so a known fix that matches on words ("timed out", "429") could never match a failed job.
- Live chat: `StaffDb.away` emails a staff reply to a visitor who left an email and is no longer on the page (REQ-035). Each brand sends its own `chat_reply` template.

Test: src/chat/chat.test.ts, src/platform/platform.test.ts (the masked message), src/heal/heal.test.ts
