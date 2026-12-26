# hub: every save answers, and nothing typed or shown once is lost (REQ-135)

Found by using the hub by hand on a phone as each role. No migration.

- **A new hire's setup password was never seen.** Hire moves the person to the next list, and the password stood on the row that left. It now stands in a window of its own with a Copy button until it is closed; the Escape key does not close it.
- **Saving call scripts wiped them.** The form opened empty, so saving one line replaced every script of that business. It opens on what is saved. A line without a step or an answer, which was dropped without a word, is refused by its number (`src/lib/phone/script-text.test.ts`).
- **A save gave no answer.** A form in a pop-up closed and said nothing. Each action now says what happened in one short line at the top ("Noted.", "Given.", "Closed.").
- "Skipped. The invites now leave that day out." and other plain answers had an "I have copied it" button. Only a password or a key has it.
- A phone number is taken as people write it (416 555 0100) and an amount with a comma or a dollar sign ($25,000). A wrong email or number says what to enter, not "Check how this is written."
- The meeting time has the phone's own time picker. Pop-ups that said "Note" on the button that saves say "Save", and the note and status of a lead name the lead.

Test: `hub/scripts/e2e/buttons.mjs` follows the new answers.
