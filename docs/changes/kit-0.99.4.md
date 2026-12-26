# Kit 0.99.4: a tab's large title stands over its column on an iPad (REQ-120)

**Fault.** On an iPad each tab ("Today", "Rent it nearby", "Hello") had its large title hard against the side menu, while the words and
cards under it stood in a column further in. Seen on every tab of every role in the Simulator pictures of Ajar.

**Cause.** The title is the system's own. Beside a side menu the system puts it at the edge of the space it is given and knows nothing of
the page's column.

**Fix.** On a tablet and an open fold (both sides of the window at least 600 points: `pageTitle` in `native-app/layout`) the page draws
that title itself, over its column. The small title comes into the bar once it has scrolled away, as on an opened page. The search stays
the system's. A phone keeps the system's large title, also on its side.

Checked: the rule has a unit test and the types pass here and in Ajar's app. How it looks is proven by the next Simulator run.

**A brand:** takes this version in the site and in the app before its next iPhone build. Nothing else.
