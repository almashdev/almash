# @almash/kit/forms
Form error summaries in plain words: `validityMessage`, `fieldsNamedIn`, `summaryTitle`, `problemLine`. Wire up: wrap the business's forms with the summary component of ui.

Keep what was typed (`@almash/kit/forms/keep`, client): a public form comes back after a refresh, for a day, from the visitor's own browser; sent clears it. `<KeepForm name="contact" />` inside any `<form>` with named fields (plain or controlled) and `forgetKept('contact')` when it was sent; or `const [f, setF, drop] = useKept('request', start)` in place of useState where the answers and the step live in state. Passwords, codes, card data, files, hidden fields, trap fields and signatures are never kept; add `data-keep="off"` to leave another field out, or name it in useKept's third argument.

Amounts typed with a comma (`@almash/kit/forms/amounts`, client, kit 0.121.27): `<Amounts />` once in the root layout. In every text field with `inputMode="decimal"`, 12,50 becomes 12.50 and $1,250 becomes 1250 when the person leaves the field or sends the form, before the browser checks it. A list of numbers never belongs in such a field.
