# Kit draft: a staff alert reaches its person, app first (REQ-161)

- New `reach` (`@almash/kit/reach`, `/server`, `/view`, `reach.css`) with `sql/staff-reach.sql.tmpl`: an alert nobody opened in the app goes on to WhatsApp, then a text, after 5, 10 or 60 minutes. It is dropped when they opened it or the matter is done. Where there is no phone line: the app, then an email.
- New in `comms`: `whatsapp.ts` (hub only), `hub-staff.ts` (a business's message to its own people, and the answer that comes back), `plainSigns` in `sms.ts`: curly quotes and other marks that make a text cost double are written plain. `composeText` uses it.
- `comms_history` rows say `via`: a text or WhatsApp.
- All off: the switch is off and the list of alerts is empty.
- Needs hub 0060. A brand's steps, the table of the eight businesses and the calls for the agents: `packages/kit/src/reach/README.md`.
- Tests: `sql/tests/70_staff_reach.sql`, `comms/whatsapp.test.ts`.
