# Kit 0.99.15: investor updates without build words, typed words stay in every box (REQ-135)

An investor opened their page in the AdRunners app and read "Release 60-SUPPLIERS" and "Change record: docs/changes/0150_suppliers.md." The feed now leaves out every line that names a change record or a file of the repository. A title that may not be shown becomes "Release 60", or "What changed" for a note named by its date.

`useSavedFields` (0.99.10) also lost words: a box that the page holds no saved value for, such as "Add a run", was emptied when any other value of the page changed. Its words stay now. AdRunners, BuyBack, CleanGuys and PiggyBank use it. Test: `packages/kit/src/native-app/fields-saved.test.ts`.

**A brand:** nothing to do besides taking the tag. No migration. Test: `packages/kit/src/investor/investor.test.ts`.
