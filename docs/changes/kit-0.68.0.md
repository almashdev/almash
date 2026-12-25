# Kit 0.68.0: the widgets' limits (REQ-120)

Found by the review of the CleanGuys widgets.

- `app.glance_phone_put` keeps the ten phones a person opened last. Before, one signed-in person could fill the minute tick with phones.
- `runLive` sends ten cards at a time and starts no more after 20 seconds. Before, a push service that did not answer could hold the minute tick for many minutes. A phone that was not reached is looked at again in 5 minutes.
- `glance/README.md`: a person whose access was ended gets "sign in again" from the glance routes, so the widget empties.

Not in the kit, to check in each brand's own push tables: alerts still waiting for a phone are deleted when another person signs in on it, and old rows are deleted by the time they were to be sent, not the time they were made.

A brand that already has `glance`: a new migration that replaces `app.glance_phone_put` with the template's, then the new kit version.
