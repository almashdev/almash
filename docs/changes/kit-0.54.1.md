# Kit 0.54.1: app parts for the iPhone Duo (REQ-120)

- A pull to refresh counts only for a touch that began with the list at its top, never while a sheet is open. Before, dragging inside a sheet could reload the page behind it.
- `Sheet` scrolls when it is taller than the window, clears the keyboard and the phone's edges, and is at most 640 wide.
- `PortalShell` puts its tabs at the left on a wide, low window, and its portal row scrolls sideways.
- A choice with more than 8 options is one button that opens a sheet. A row that opens nothing shows all its text.
- `native-shots.yml`: the Simulator check covers the iPhone Duo (folded, open wide and tall, half open), iPhone and iPad, in light, dark and large text, and saves small pictures on the calling repository's `app-shots` branch. It runs the MIT tool skarol/duoctl at a pinned commit, in a job without secrets.

Checked: type check against React Native 0.88 in the Ajar app, the kit's unit tests, every TokenRocket screen by eye in the web preview. Not seen on a Simulator yet.
