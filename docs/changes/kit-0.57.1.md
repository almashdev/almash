# Kit 0.57.1: parts that did not fit a phone (REQ-120)

Found by looking at every CleanGuys staff screen at 375 px.

- Self-healing: "Switch off" was one letter wide. A row's button and its form keep their width; an incident reads top to bottom.
- Emails to you (Admin settings): the choice and Save stand on one line, under the name on a phone, and the choice has a border.
- Academy progress table: words and amounts keep to one piece and the table scrolls inside its card.
- Live chat inbox: the list ran past the right edge of a phone and the "waiting" label was as wide as the row.
- Visitor chat: Save beside the contact field broke into "Sa" and "ve".
- Investor documents: the file field stays inside its card.
- `longDate` tells a time as its day in Toronto. After 7 or 8 in the evening it told the next day.

No markup or data changed: a brand gets it with the version bump.
