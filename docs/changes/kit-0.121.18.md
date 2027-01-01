# Kit 0.121.18: a tap works the first time while the keyboard is up

REQ-120. Seen on an iPhone in Ajar's film of a lister adding an item: "Tools" was typed in the Find box of the category
panel, and the tap on the one choice left only closed the keyboard. The choice needed a second tap. So did any button of a
form page in every brand app.

- Cause: a page drawn from the server is a list without `keyboardShouldPersistTaps`, and React Native then spends the
  first tap on closing the keyboard, for everything inside the page, a panel over it included.
- The page list, the chips, the portal tabs, the bar's menu and the error page now hand the tap on. A tap on empty space
  still closes the keyboard.
- `typing.test.ts` fails when a scroll view or list of the kit's app part is without it.
- A brand adds the same to its own horizontal rows (`<ScrollView horizontal`) inside pages.
