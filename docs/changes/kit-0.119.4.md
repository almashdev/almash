<<<<<<< HEAD
# Kit 0.119.4: "Answer by tomorrow" on widgets (REQ-120)

- A day inside a sentence of a widget or Lock Screen card is written small: "Answer by tomorrow", "iPhone 13, by today". On its own it stays "Tomorrow". Seen on BuyBack's widgets (Jan 1); BuyBack, Boook and CleanGuys use such sentences.
- The change is in `sayer` (`@almash/kit/glance`), so every brand gets it. Test: `packages/kit/src/glance/model.test.ts`.
- A brand's steps: take the tag with the next release. No migration, no new store build.
=======
# Kit 0.119.4: a photo that never comes is forgotten (REQ-140)

- Found by the full simulation: two businesses on boook.ca have a stored photo address that is gone, so their cards showed "photos coming soon" in the places kept for businesses with photos. Ajar has the same.
- `photoCache` takes `onAnswer(url, answer)`, called once each time a website was really asked: `ok`, `gone` (404 or 410) or `refused` (any other answer without a picture: busy, down, a page in its place). It is not called when a website is being left alone, so one bad minute is not counted many times.
- A brand counts the answers in its database, forgets an address that stays bad and keeps it out when the website is read again. `ok` starts the count again. Boook: migration `photo_gone`.
- There is no tag kit-v0.119.4: this ships in kit-v0.120.0.
>>>>>>> origin/main
