# Kit 0.81.0: Still to pay, one list of what a customer owes (REQ-112)

No database change.

- `payments/owed` and `payments/OwedList`: every open amount (an accepted offer, the rest after a part payment, a later charge, an invoice) with its words, day and own Pay button, on the account's first page, on the item and in the phone app. The total shows from two rows in one currency.

What a business does: a function in its database gives the open amounts of the signed-in customer, its server puts them into words, and the page draws `<OwedList rows money day renderPay look />`. An app with view documents uses `owedBlocks`.
