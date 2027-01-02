# Kit, next version: the finance agent asks for what customers owe (REQ-161)

`sql/collect.sql.tmpl` and `collect`, one migration and one page for each business where customers owe money. Steps, hooks and a table of the eight businesses: `packages/kit/src/collect/README.md`.

1. **Who owes.** `app.collect_owed` reads the business's one amount and adds why somebody is not asked. `app.collect_rows` is one line a person with the day of the next request.
2. **A request.** At most six in about three weeks, one a day, 9 to 20 local time. Each is checked again in the moment it is sent: amount, words, link, and whether they paid, answered or named a day.
3. **One owner.** The site's own reminders stop while the agent asks, and go on by themselves when it is off. What one sent counts for the other.
4. **Being checked is not owed.** A transfer that waits for a person, a payment under way and cash that was only mentioned stop every request. Nobody is told that it is paid.
5. **To dos that close by themselves.** Call somebody who does not answer, look at a total after money was given back, cash that is not recorded, and for an Admin: nobody asks.
6. **Card disputes.** One answer, with a complete file, before the deadline.

After a review:
- A question nobody answered holds every request, with a To do after 3 days. At most eight requests in any 30 days.
- No amount above what is due beside owe, pay or due. "CAD 700" is read. Only an amount offered from now on is taken. Addresses without `https`, email addresses and words that give time are checked.
- "We gave money back" has a button "It is owed", for that item and that sum, and a To do also while the part is off.
- A named day stays when another debt falls due: only the new one is asked for. Site and agent use one rule.
- "Do not chase" on a person stops the site for every item. The site's question reads one customer: new hook `_collect_owed_near`.
- Dispute evidence whose sending broke off is unknown, never sent again by itself, and a person clears it.

An agent records, moves and promises no money. Everything starts off. Tests: `sql/tests/67_collect.sql`, `collect/collect.test.ts`. Fits Ajar, Boook, CleanGuys, Zillions and AdRunners; TokenRocket in part; not BuyBack and PiggyBank.

Agent instructions: the brief COLLECT and the calls are at the end of the README, for the engine
Guide: each business adds the page "Money owed" for Finance and Admins
What's new: none here, each business writes its own line
Deck: none, shared code
