# @almash/kit/forms
Form error summaries in plain words: `validityMessage`, `fieldsNamedIn`, `summaryTitle`, `problemLine`. Wire up: wrap the business's forms with the summary component of ui.

Keep what was typed (`@almash/kit/forms/keep`, client): a public form comes back after a refresh, for a day, from the visitor's own browser; sent clears it. `<KeepForm name="contact" />` inside any `<form>` with named fields (plain or controlled) and `forgetKept('contact')` when it was sent; or `const [f, setF, drop] = useKept('request', start)` in place of useState where the answers and the step live in state. Passwords, codes, card data, files, hidden fields, trap fields and signatures are never kept; add `data-keep="off"` to leave another field out, or name it in useKept's third argument.
