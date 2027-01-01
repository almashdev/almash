# Kit 0.121.8: the chat's line leaves the page's own button free (REQ-145)

- On a phone the line that the live chat says first could lie over the main button of a page, which is often a link. It now waits while it would cover a link or button that looks like one, and comes when the visitor moved on.
- SQL templates, for a brand that applies them from now on (the eight brands have the same in their own migrations):
  - `agents-learn`: an agent also stays silent about a booking, an order or a request when a colleague just wrote to that person. An agent's note about it is allowed. Leave the `_agent_people` line out where one record belongs to two people.
  - `follow-ups`: nobody is followed up when our last message is more than a week old.
  - `mail-holder`: a colleague who has an hour to answer an email sees a To do for it; a lead that somebody took meanwhile stays theirs.
- A brand's steps: take the tag. The line and the chat button take `--brand` and `--on-brand`; a brand with other names sets them on `.akch, .akch-launch, .akch-nudge`.
- A follow-up that no agent took before the evening is taken off the list at 8 and comes back the next morning, so none is sent at night (sql/follow-ups). Before, one that waited for the day's budget could leave just after midnight.
- What a person of ours asks an agent to send goes out also when a colleague wrote a short time ago (sql/agents-learn).
