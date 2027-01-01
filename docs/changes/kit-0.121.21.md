# Kit 0.121.21: 12,50 is twelve and a half (REQ-120)

- Found by Zillions (Jan 1). A phone set to a region that writes 12,50 (French Canada, most of Europe) has a comma on its number keys and no point. The sites take commas out of an amount, so 12,50 became 1,250.
- Fix in one place: `Field` turns a comma that is typed in a `decimal-pad` field into a point (`pointTyped` in `src/native-app/typing.ts`). A pasted "1,250" stays as it is.
- Who needs it: every brand, with the new tag in the app's folder. AdRunners, Boook and PiggyBank have their own `Field`: pass an amount through `pointTyped(text, before)` there. Zillions has its own repair (PR 222).
- On the server: `amountText(typed)` from `@almash/kit/native-app/typing` reads "12,50" as 12.50 and "$1,250" as 1250. Use it wherever a brand has `replace(/[$,\s]/g, '')` on an amount (AdRunners, Boook, BuyBack and PiggyBank do), so a website form is right too.
