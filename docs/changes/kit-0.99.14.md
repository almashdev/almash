# Kit 0.99.14: investor updates without build words (REQ-135)

An investor opened their page in the AdRunners app and read "Release 60-SUPPLIERS" and "Change record: docs/changes/0150_suppliers.md." The feed now leaves out every line that names a change record or a file of the repository. A title that may not be shown becomes "Release 60", or "What changed" for a note named by its date.

**A brand:** nothing to do besides taking the tag. No migration. Test: `packages/kit/src/investor/investor.test.ts`.
