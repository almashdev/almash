# Kit 0.116.2: the side tabs of a wide window stand clear of the top, and the no signal line is a box (REQ-120)

- Seen on the open iPhone Duo Simulator: the first tab at the left stood against the top edge and its round corner. On an iPad on its side it stood under the clock.
- `native-app/PortalShell`: the side tabs start below the top safe area, with the same space as the other edges. Tabs along the bottom do not change.
- `SavedLine` on a page ("Weak or no signal. This page is from 3:10 p.m.") was a grey band that stopped short of the clock of the open Duo. It is now a rounded box in line with the page. The one line over every screen does not change.
- A brand's steps: raise the kit in the app. No migration.
