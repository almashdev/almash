# kit 0.116.0: an e-Transfer is matched by code, then the site's AI, then an agent, and only then a person (REQ-136)

Carried over from the reference platform (its REQ-1468). No brand used `sql/bank-receipts.sql.tmpl` yet, so it is changed in place.

- **Code.** Up to $1 above what is owed is what is owed, with the order's number or the full name. An exact amount wins over a near one.
  What is owed is recorded, the rest is kept beside the payment. A payment of that customer typed by hand around that day, with no bank
  email of its own, stops every automatic match, and so does a person who was asked already or money sent over five days ago. So does a number of one order with the name of another customer it fits. Somebody who
  paid for one customer before, and only for that one, is known for the exact amount.
- **The site's AI**, from minute 4 (`payments/etransfer-judge`). It only names an order. `app._bank_pick` checks it and records or refuses.
  Without the number or the full name it needs a shared name, the exact amount and the customer's own words about that amount.
- **An agent.** The To do goes to Finance with what the code and the AI found and the orders it may be. The finance agent takes it like any
  other To do, reads those orders and leaves a note. An agent never records money: that rule of every site stays.
- **A person** decides last, with one tap.

A brand adds, besides docs/changes/kit-0.93.2.md:

1. `app._bank_words(item, from, to)`: what was written with the customer of that item. `mine` is true for our own words.
2. `app._bank_todo` writes a To do of the Finance role that opens the e-Transfers page.
3. In the minute job, every five minutes: `runEtransferJudge({ due, ask, said })`, then `app.bank_receipt_tick()`.

Still off until an owner switches it on. Unproven e-Transfers always go to a person.
