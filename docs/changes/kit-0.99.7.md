# Kit 0.99.7: the same refusal twice in a row keeps what was typed (REQ-135)

**Fault.** On a page that answers a refused form with `?ok=0` (Admin > Investors in every brand), the first refusal kept what was typed. The
second press with the same mistake lost it, and the page stayed where it was, so nothing told the person that it was refused again.

**Fix.** `<KeepPlace />` reads `ok=0` in the address as a refusal of the whole page, as it did `error=` and `problem=`. Each such refusal
puts back what was typed and shows its words again.

Checked in CleanGuys on a local copy at 375 and 1440 px: a document without a file refused twice, an investor whose email exists refused
twice, then a save.

**A brand:** takes this version. Then look at the brand's own `rethrow` in `src/lib/db`: a refusal that our database functions raise with a
code other than P0001 (22023, 23505, P0002: "That email already belongs to an investor.", "Tick the box to agree to sign electronically.")
must reach the person as written. CleanGuys showed "database call failed (23505)". Its fix: an error whose `routine` is `exec_stmt_raise` was
written by our own function, so its words are for people.
