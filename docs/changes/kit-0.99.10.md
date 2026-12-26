# Kit 0.99.10: an app form shows what was just saved (REQ-135)

**Fault.** In three phone apps a staff form that opens with saved values went back to the values from before the save. In BuyBack the grade of a phone was saved, and "Change the grade" then stood there with the old grade and an empty IMEI. A second save would have put the old values back without a word.

**Fix.** `native-app/useSavedFields`: when the saved values change, each field nobody typed in shows the new one. A field someone is typing in stays.

**A brand:** one line in its shared form, after the state: `useSavedFields(init(), setValues);` where `init()` makes the opening values. BuyBack, CleanGuys and PiggyBank need it. Boook starts its form again already; Ajar, TokenRocket, AdRunners and Zillions keep what was typed.

No migration. Test: `packages/kit/src/native-app/fields-saved.test.ts`.
