# Kit 0.104.1: a text box no longer jumps when you leave it (REQ-112)

- What: when the Speak button leaves a text box, the box gets its room and its height back in one step.
- Why: with "reduce motion" on, sites let every change take a millisecond. For one frame the box was 39 px taller, so a press on the control below it (a choice, a Continue button) landed beside it and did nothing.
- Found by: Ajar's browser tests for the bug report and the page refresh, which run with "reduce motion".
- Rollback: install the tag before.
