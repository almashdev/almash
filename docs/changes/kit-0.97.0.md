# Kit 0.97.0: only a business on both lists waits for its turn (REQ-105)

Owner, Dec 26: "10 a day isn't enough". Ajar and Boook may each grow to 200 invitations a day. Until now every business waited for its 30 days of 120 (kit 0.91.0), also one that is on one list only.

`sql/invite-who.sql.tmpl` gains:

| Function | What it answers |
|---|---|
| `app.invite_may_write(email, second, day)` | May this brand write first to this address on this day? It takes the place of `app.invite_turn` in the release and in the counts. |
| `app.invite_step(start, days before, cap)` | How many may leave today: 25, 50, 100, 200. The days before are the days on which invitations really went out. |
| `app.invite_domain_key(address or host)` | The hash that stands for a domain. |
| `app.invite_compare(step, own, other)` | Called by the server job only. |

The brand writes `app.invite_domains()` returns jsonb: `{hash: last day it wrote first, or null}` for every business it lists and every one it wrote to in the last 40 days.

Rules of `invite_may_write`, in order:

1. No comparison yet: everybody takes turns.
2. A domain the comparison does not know (added since) waits for the next one.
3. The other brand wrote in the last 30 days: no.
4. Only on this brand's list, comparison not older than 7 days: yes.
5. Otherwise its turn (`app.invite_turn`, unchanged).

`almash job ajar invites-compare` runs each morning at 12:40 UTC (`almash-invites-compare.timer`), before either brand sends. It makes both brands stricter first and only then writes the new lists, so a run that fails half way never leaves both free to write to one business. A failure alerts. No name and no address leaves a brand: only SHA-256 hashes, on the same server.

A brand that has `invite-who` copies only the part under "two brands with overlapping lists".
