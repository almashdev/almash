# Kit 0.119.0: agents learn from the team and never write over it, and the chat speaks first (REQ-145)

- New `sql/agents-learn.sql.tmpl`. An agent sends nothing for two hours after a person of ours wrote to the same customer, until the customer writes again. Once a day the runner reads where a person answered after an agent and keeps up to three short rules; they go with each item. A rule with a number, a name, a link, or a word about money, safety or a check is not kept. An Admin reads and removes them on the Agents page.
- New `sql/follow-ups.sql.tmpl`: every lead gets up to four messages in all (the answer, then about 1, 2 and 4 days later), and it stops when they write, buy, say no, or a person takes over.
- `chat/Nudge.tsx` and the `nudges` prop of `ChatWidget`: the chat says a line about the page after 45 seconds, then 2, 4 and 6 minutes after the one before, four in a visit. "No thanks" ends it. Never in a portal, on a booking, signing or payment page, over an open dialog, or while somebody types.
- Runner: `siteLearn` once a day from 6 am Toronto, out of the same monthly limit. A site without the new step is left alone.
- A brand's steps: raise the kit; one migration with `app._agent_talk(timestamptz)` and the template after it; `nudges={(path) => [...]}` on its chat.
