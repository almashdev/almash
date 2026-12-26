# Kit 0.99.9: a refused form keeps the newest words, and a save does not load the page anew (REQ-135)

**Faults, found in the browser tests of Zillions.**

1. `<KeepPlace />` puts back what was typed after a refusal. It stood aside only for real key presses, so words from the Speak button or the
   browser's own fill-in, given within ten seconds of a refusal, were replaced by the older ones.
2. A form that keeps its refusal beside its own button (no `?error=` in the address) lost what was typed when the same mistake was sent twice.
3. After a save that comes back with an answer in the address, `SaidOnce` took the answer out with `history.replaceState`. While the page's data
   was still on its way, Next could not match the page with the changed address, asked three times and then loaded the whole page anew: the page
   flashed and the answer to the save was gone (about one save in six on a busy machine).

**Fix.** Any input ends the putting back. A refusal that still stands in the form itself counts again. `SaidOnce` changes the address through
the router.

Checked in Zillions on a local copy: the same wrong value sent twice and a third one, then newer words; ten saves of one quote in a row, each
answered, none with a page load, the page in its place; 18 runs of the test that showed the fault, none with a page load.

**A brand:** takes this version. Nothing else to do.
