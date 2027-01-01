# Kit 0.121.25: a sentence that ends in a time has one full stop (REQ-156)

- `time` `stop(text)`: adds the full stop unless the text has it. "10:00 a.m." stays as it is, "Nov 8" becomes "Nov 8."
- `almash-check-text` fails on a time put straight before a full stop (`{when(x)}.`), which people read as "10:00 a.m..". Write `{stop(when(x))}`.
- A business that takes this kit puts its own places right in the same change.
