# Kit 0.106.0: one order for every feed (REQ-129)

Ajar and Boook each had an order of their own. The rule is now in the kit and both call it.

- `sql/feed-order.sql.tmpl`: `app.feed_score` and `app.feed_step`. Nearest first. Each further thing of one seller counts as 4 km farther, no price as 10 km farther, a real photo as 10 km nearer (an example photo does not count). Inside a step of 25 km the kinds take turns, six of a kind in a step.
- `browse`: `SORT_WORDS`, the words of the four choices: Nearest first, Price: low to high, Price: high to low, Newest first.

A business that lists things to rent copies the template into its next migration and calls the two functions in its list. The others change nothing.

Checked: `src/sql/tests/59_feed_order.sql`. With 16,000 places (Boook) and 133,000 shop items (Ajar) in a local database the lists answer as fast as before.
