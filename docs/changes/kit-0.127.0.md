# Kit 0.127.0: date and date range fields for public forms (REQ-159)

`src/ui/date-field.tsx`, `date-field.css` and `date-field-logic.ts`. A business swaps `<input type="date">` for `DateField` (or a pair for `DateRangeField`), imports the CSS and sets the `--df-*` colours to its own. The form posts the same names with the same `yyyy-mm-dd`, so no server change. Adapted from the reference platform's date fields.

Also `today.css`: the row chevron no longer takes taps meant for the row.

Migration: none
Agent instructions: none
Guide: none, a form field the visitor already knows how to use
What's new: each business writes its own line
Deck: none
