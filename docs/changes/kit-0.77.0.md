# Kit: three tips from a UX reel (REQ-131)

- `motion/runtime`: a mistyped email says what is wrong under the field (`mo-hint`), and a phone number left in a `tel` field
  is set out as (416) 555-0100 (`data-mo-noformat` opts a field out). The words are in `forms/email-hint`.
- `search`: an empty box lists the last five pages picked, on that device only. Records are never kept.
- `chat/Inbox`: a reply shows the moment Send is pressed, marked Sending, and comes back to the box if it fails.

A brand does nothing: take the tag. It needs `motion/motion.css` and `chat/chat.css` as before, and no migration.
