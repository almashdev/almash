# Kit 0.121.16: the app stays open when an iPhone Duo is opened again (REQ-120)

- Found in BuyBack's Duo runs of Dec 26 and Jan 1. With a page on screen, the phone was opened, folded and opened again: the app closed, both times at the same step. The log only said that the app did not answer; the iPhone's own crash report in the same artifact (`BuyBackProgram-*.ips`) shows 74,496 calls of the system's navigation bar calling itself until the memory for calls was full.
- Likely cause, read from the code: the app plugin tells the bar which list is the page's. React Native keeps a list that has gone and gives it to the next page that needs one, and nothing told the first bar. In a wide window BuyBack's page changes to a list with a page beside it, so each fold swaps the lists.
- Fix in the app plugin (`native-app/bar-plugin`): before React Native keeps a list for later, and when a list goes to another page, the first bar lets go of it.
- Proof still to come: BuyBack's next Duo run has the same step, which closed the app 2 of 2 times.
- A brand's app gets it with its next build: take the tag, nothing else. A Duo check should open the phone twice with a page on screen, and fail when the run leaves a crash report with the app's name.
