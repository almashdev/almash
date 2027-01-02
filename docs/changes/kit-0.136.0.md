# Kit 0.136.0: lists with pictures, paired buttons, tiles with icons, useful empty pages (REQ-159)

The phone apps draw more of what CarmaCars draws. Each brand keeps its own colours. No server change and no new endpoint.

- A list item with an `image` shows it at the left of its row. Before, the app ignored it.
- Two short buttons (12 letters or fewer, never a danger button) that follow each other share one line. With large text each keeps its own line.
- A number tile shows an icon, two to a line, and a lone one fills the line. A tile with `to` opens it.
- An empty page shows an icon, one line and the next action (`action` on the list, else the page's New or Add action).
  An empty part of a page keeps its quiet line, now with a small icon.
- A brand app gets this when it takes the kit tag. Pictures, `to` on a tile and `action` on a list show once its server sends them.
- Icons need `react-native-svg`; without it the words stand alone.
