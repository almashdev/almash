# Kit 0.121.27: a website form takes 12,50 (REQ-120)

- Found and first built by PiggyBank (Jan 1). On a phone whose region writes 12,50 an amount field of a website shows a comma key and no point. The form then refused the amount, or the server read it wrongly.
- `<Amounts />` from `@almash/kit/forms/amounts`, once in the root layout, puts the amount right when the person leaves the field or sends the form. It covers every text field with `inputMode="decimal"`, for every role, in one place.
- It touches one amount only, never a list or words. The server still reads the amount with `amountText`.
- Every brand: take the tag and add the one line to `src/app/layout.tsx`. PiggyBank has its own.
