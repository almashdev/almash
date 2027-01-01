# Kit 0.119.4: "Answer by tomorrow" on widgets (REQ-120)

- A day inside a sentence of a widget or Lock Screen card is written small: "Answer by tomorrow", "iPhone 13, by today". On its own it stays "Tomorrow". Seen on BuyBack's widgets (Jan 1); BuyBack, Boook and CleanGuys use such sentences.
- The change is in `sayer` (`@almash/kit/glance`), so every brand gets it. Test: `packages/kit/src/glance/model.test.ts`.
- A brand's steps: take the tag with the next release. No migration, no new store build.
