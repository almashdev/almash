# Kit 0.121.7: fast letters stay in order on an iPhone (REQ-112)

- Kit 0.120.2 turned the keyboard's grey word off. That was not the whole cause: the finger test still read "A quietce near the lake pla" in a field of one line.
- Cause, read letter by letter on iOS 26 (Jan 1): after each letter React Native compares the field's words with its own copy, finds a small difference in look and writes the same words again. While it writes, the keyboard hands over the letters that wait. Then React Native puts the cursor back to where it was before them, and the next letters land in the middle. A plain iPhone field with the same typing was right every time.
- Proof on the same iPhone: with the writing back, 1 of 3 fast sentences was right. Without it, 9 of 9 were right, and so were the slow ones and those typed on the keys.
- Fix in the app plugin (`native-app/bar-plugin`): while somebody types in a field of one line, React Native compares the words only, as it already does for Korean and for passwords. Words that the app itself changes (a phone number put in groups, a field made empty) are still written.
- A brand's app gets it with its next build: take the tag, nothing else. Its finger test should compare the whole sentence.
