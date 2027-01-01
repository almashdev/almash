# Kit 0.120.2: letters stay where they are typed on an iPhone (REQ-112)

- Found by the finger test of the Boook app on iOS 26: "A quiet place near the lake", typed in a field of one line, became "A qu place near the lakeiet" or "A place near the lake". All four tries in one-line fields, none in boxes of several lines. The test had passed because it looked only for the last words.
- Cause: since iOS 17 the keyboard draws the word it expects, in grey, behind the cursor. React Native reads those letters as typed and puts them back as real text. React Native has no switch for it.
- The app plugin (`native-app/bar-plugin`) turns that one guess off in every React Native field. The suggestions above the keyboard and the correction of typing mistakes stay.
- A brand's app gets it with its next build: take the tag, nothing else. Its finger test should compare the whole sentence.
