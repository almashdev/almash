# Kit 0.86.0: the app's bar for a brand with its own letters (REQ-112)

A brand that only takes the version changes nothing. An app without `<BarProvider>` looks as before.

- `native-app/bar` (the one drawn on Android): the title and the menu use the brand's `look` (letters and corners), and the bar keeps clear of a side safe area.
- The names `cart` and the word Refresh have their icons.
- `useUnderBar(shows)`: how much of a line of the brand's own above the page (no connection) the iPhone's bar covers. Give it to that line as `marginTop`, or the line hides under the bar on a page whose list runs on under it.
- `useBarMoved()`: for a page in a scroll view of the brand's own: call it with how far the page is, and the bar brings its title and its line.
- `PullActionsList` under an iPhone's bar uses the list's own `renderScrollComponent`, so a list that keeps its place when a phone is folded still does.
