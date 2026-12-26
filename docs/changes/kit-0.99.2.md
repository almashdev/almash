# Kit 0.99.2: no empty strip over a page opened with no signal (REQ-120)

**Fault.** In a real iPhone build an opened page that had its words at once, as a saved page with no signal does, could stand about
50 points too low, with an empty strip between the bar and the page. Seen on the opened iPhone Duo in CleanGuys, on two of three pages.

**Cause.** The first height the system gives for the bar can have room for a large title. The page kept that place, as it does while a
large title goes into the bar, although an opened page has no large title.

**Fix.** Only a tab and a page with a search keep their place when the bar gets lower (`keepsPlace` in `native-app/bar-map`). An opened
page takes the new height.

The line about the signal now writes "3:10 p.m.", as the sites and the rest of the apps do. It wrote "3:10 PM".

Checked: the rule has a unit test. The strip was seen in pictures only and its cause was read in the code, so the next Simulator run is
the proof.

**A brand:** takes this version in the site and in the app before its next iPhone build. Nothing else.
