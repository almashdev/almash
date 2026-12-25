# Kit 0.73.2: the Report a bug window (REQ-113)

`bug-report/bug-report.css`: the circles under "How bad is it?" are level with their words.

Every brand: take the tag.

The window stands at the end of the page, outside the portal's own element. A button class or a colour that is set only inside `.portal` does not reach it. Checked in every brand on December 25:
- BuyBack: `.pb` works, but its colours (`--p-navy`, `--p-amber`, `--p-line` and the rest) are set on `.portal` only, so "Send report" is not amber and the borders lose their colour. Set the same colours on `.akbr-dialog` too: in `src/app/portal.css`, move the `--p-...` values of line 2 into a rule `.portal, .akbr-dialog { ... }`.
- Ajar, AdRunners, Boook, CleanGuys, TokenRocket, Zillions: their button classes work everywhere. No step.
