# Kit 0.91.0: two brands take turns to invite the same business (REQ-105)

`sql/invite-who.sql.tmpl` gains `app.invite_turn(email, second, day)`. Ajar and Boook both list boats, jet skis, chauffeurs and small stays, so one business can be on both lists. Each email domain has its own 120 days: 30 for Ajar (`second` false), a pause of 30, 30 for Boook (`second` true), a pause of 30.

Each brand works it out from the address alone, so neither learns who is on the other's list, and nothing depends on the hub. The function text must stay the same in both brands. Ask it on the day the invitation is released.

A brand that has `invite-who` already copies only this function. Emails about a customer's own request do not wait for a turn.
