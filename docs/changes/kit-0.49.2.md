# Kit 0.49.2: no money is taken on a closed card link

- `settlePayLink` asks the database (`payreq_settle`, which answers without writing) before it captures a card. A link that was replaced, cancelled, or whose amount changed while the card form was open lets the authorization go: the person is told nothing was charged. Before, the card was charged and the money stood only in the unlinked payments.
- No brand needs a new function. A brand that also wants a to-do for money taken in that very moment patches its own `app.payreq_settle`.

Test: src/payments/flows.pg.test.ts
