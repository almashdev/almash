# Kit 0.120.6: the chat's line gives way, and an emailed answer to a colleague is theirs (REQ-142, REQ-145)

- The line that the live chat says first lay over the Search button on a phone, and over date fields on a wide screen. Now it is measured before it is shown: where it would lie over a field or the button that sends a form it waits and tries again, and it does not count as said. After a scroll, a turn of the phone or a tap into a field it goes away by itself. That is no "No thanks": the next one comes at its time.
- `sql/mail-holder.sql.tmpl`: an email from somebody a colleague already talks to is that colleague's lead for an hour, then an agent answers it. An emailed question about something open, or to the privacy desk, gets its answer and no follow-up. A colleague who holds any open lead of a person stops follow-ups to them. It goes after `mail-answer` and `follow-ups`.
- A brand's steps: take the tag. One migration from the template where emails are answered.
