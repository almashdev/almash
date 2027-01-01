# Kit 0.121.5: a phone number field opens the number keyboard (REQ-120)

- Found in BuyBack's iPhone pictures (Jan 1): "Mobile number" on a form showed the letter keyboard. The form document has no kind for a phone number, so every form drawn from it in every brand did the same. Most fields also did not offer the person's own number or email address above the keyboard.
- Fix in one place: `src/native-app/typing.ts` reads the label of a field that asks for one known thing (phone, email, your name, postal code) and gives it the right keyboard, capitals and suggestion. `Field` in `rn/ui.tsx` uses it. What a field says itself still wins, and a search such as "Name, company or email" stays as it was.
- Who needs it: every brand, with the new tag in the app's folder. AdRunners, Boook, PiggyBank and Zillions draw their own `Field`: they spread `typingFor(label)` from `@almash/kit/native-app/typing` before its props.
