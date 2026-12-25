# Kit 0.73.3: a visitor who asks for a person waits again (REQ-050)

An automatic answer closes a conversation in the reply watch. When the visitor then tapped "Talk to a person", only a handoff line was written, and the watch ignored it: no To do after ten minutes, and no role agent where its work list reads `app.reply_unanswered`. The handoff line now opens the conversation again, from that moment.

Every brand with the reply watch: a new migration that changes `app.reply_watch_row()` the same way (`pg_temp.patch_fn`), and a test. A brand whose agents have their own list of waiting chats checks that list too. Then try it on the site: ask something the assistant answers, tap "Talk to a person", and see the chat wait.

- Zillions: 0140. CleanGuys: 0155, with its own agent list.
- Ajar, AdRunners, Boook, BuyBack, PiggyBank, TokenRocket: still to take.
