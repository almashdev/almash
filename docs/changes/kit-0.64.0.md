# Kit 0.64.0: icons on an app's tab bar, and a bar that reaches the screen's edges (REQ-120)

- `PortalShell`: a tab takes an `icon` (22 names in `native-app/rn/TabIcon.tsx`, shapes from Lucide, ISC licence). It needs react-native-svg; without it the words stay as they are.
- `PortalShell`: `edges={useSafeAreaInsets()}` lets the shell fill the screen at the left, right and bottom. The bar's colour then runs under the home indicator and to the side of an iPhone Duo or a phone on its side, and its buttons and the page stay clear of them. The app must not pad the shell itself on those sides.
- A screen reader now hears which tab and which portal is chosen, and a tab's number.

A brand that passes neither gets only the last point. First used by TokenRocket.

Looked at in the web build of TokenRocket's app as visitor, client and Admin, at the sizes of an iPhone, an iPhone on its side, an iPad and an iPhone Duo folded, open and open tall. Rollback: the previous version.
