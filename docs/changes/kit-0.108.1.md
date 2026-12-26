# Kit 0.108.1: a number that is twice on main can be repaired (REQ-136)

**Fault.** Two branches took the same migration number and merged one after the other. The server's migrate step then refuses the whole release (a script that goes by the marker alone skips the second file in silence), and the migration check fails on every branch: on the double number, and on the rename that would repair it.

**Now** `almash-check-migrations` lets the second file move, when all of this is true: main holds the number twice, the other file stays where it is, this file came to main later, its new number is after everything on main, and nothing in it changed but the number. Everything else fails as before. The check needs the full history (`fetch-depth: 0`), which the brands' workflows have.

Test: `packages/kit/src/lint/check-migrations.test.ts`.
