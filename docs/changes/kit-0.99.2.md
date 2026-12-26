# Kit 0.99.2: the large title keeps its margin beside a tab rail or another page (REQ-120)

**Fault.** On an iPad, and wherever the bar does not begin at the edge of the screen, the large title of a tab ("Today", "Overview")
touched the line at its left, while the page under it began 16 points in.

**Cause.** The system gives a bar inside a part of the screen no margins of its own.

**Fix.** The bar plugin looks where the large title stands after each layout. Only when it has no space at its left does the bar get
the 16 points it has on an iPhone; if the title does not follow the bar's margins, the title itself is moved in by as much. A regular
iPhone is not touched.

**A brand:** takes this version in the app and runs `expo prebuild` again before its next iPhone build.

Seen in PiggyBank's pictures from the iPad Simulator; proven there by the next run.
