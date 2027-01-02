# Kit 0.126.4: the page no longer pulls a person back to the button they pressed before (REQ-135)

- Found by a Zillions browser test that failed once in a while: Approve at the foot of a print shop's page, then its rates filled in higher up, then Save. `KeepPlace` holds the page where a form was sent for ten seconds. It took the move up to Save for the jump of the framework, scrolled back down, and the press on Save landed beside the button: nothing was saved.
- A person on a keyboard had the same: Tab to a field higher up within ten seconds, and the page went back down.
- `ui/keep-place.ts`: typing words in another field, or the Tab key, ends the hold. A tick or a pick does not, so quick ticks down a list keep their place as before. Words put back after a refusal are not typing.
- Test: `ui/keep-place.test.ts`.
- A brand's steps: take the tag, nothing else.
