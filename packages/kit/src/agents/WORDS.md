# Words, waiting and supply (REQ-145): what a brand sets

Order: five-agents, `agents-words`, `agents-waiting`, `agents-supply`, with `patch-fn.sql.tmpl` in front of each. All come after follow-ups, and each also applies alone.

| Placeholder | Meaning |
|---|---|
| `{{THEIRS}}`, `{{THEIRS_TAG}}`, `{{THEIRS_OK}}` | words for the customer's own record (`booking\|stay`), its tag in a read, the statuses in which it is confirmed (regex; take them from the brand's own status check) |
| `{{PHONE}}` | `false` where the brand has no phone line: "we will call you" is then always refused |
| `{{TIMEZONE}}` | the brand's time zone |
| `{{ROLE}}`, `{{OPEN}}` | the role of the leads and its tool that opens one, as in follow-ups |
| `{{SUPPLY_ROLE}}`, `{{SUPPLY_OPEN}}` | the role that works with the supply side and its tool that opens a lead |

Hooks the brand writes first: `app._agent_supply(app.lead) returns text` (what they are, null for a customer), `app._agent_talk(timestamptz)` and `app._agent_people(text)`. The ref of a lead may be `lead:<id>@...` or `<id>@...`. "The same words again" is checked only when `_agent_people` knows somebody for the target, or the target is an email or a phone number: a caption goes to nobody.

| Brand | ROLE / OPEN | THEIRS, TAG | SUPPLY_ROLE: who | Before it applies |
|---|---|---|---|---|
| ajar | support / lead | rental, rental | support: lister | |
| boook | sales / read_lead | stay, stay | sales: property owner | |
| zillions | sales / lead | order, record | production: print shop (`kind` supplier) | lead read and lead message tool for production |
| cleanguys | sales / lead | job, job | dispatch: crew company | the same two tools for dispatch |
| buybackprogram | sales / lead_get | sale, sale | sales: `kind` bulk or partner | `_agent_follow_ok` lets partner through |
| adrunners | sales / lead | booking, booking | ops: `wants` = deliver | the same two tools for ops; `_agent_follow_ok` lets `wants` through |
| tokenrocket | sales / lead | project, project | sales: an active `app.referral_partner` with the lead's email | write `_agent_people`; PHONE false |

Until the supply role is on, trained and has both tools, ROLE keeps those leads, with the same words in the item.

Tests of a brand that change: "free" becomes "at no charge" or "included"; "your booking is confirmed" needs the record read first; one person has one open item, so finish an item before the next one about the same person is taken.
