# Kit 0.99.19: investor updates on a phone (REQ-135)

**Fault 1.** Under Document notices the link "Open" broke into "Ope" and "n" at every phone width: the words beside it took the room. A link after the words of a list row now keeps its width and stays in one piece.

**Fault 2.** An investor could read "Not in this release: ... owner steps" and "Public keys ... baked into the build". The feed leaves out lines about owner steps, keys and the build, as it already does for files and change records.

**A brand:** nothing to do besides taking the tag. No migration. Test: `packages/kit/src/investor/investor.test.ts`.
