# Kit 0.71.1: the widget after its first real pictures (REQ-120)

TokenRocket's Simulator pictures (its run 51763506251) were the first of the new look. What they showed, and what changed:

- The small and the Lock Screen size cut their last line ("Thu, Dec 31 Pay invoi..."). A line that would be too long now has the title alone; a thing already named above has only its time.
- The large size cut a long title beside its day. The day goes under the title then.
- The large size was half empty under a small first word. A first word is larger there, it stands in the middle of the free space, and the rows stand at the bottom.
- A row with no note may use two lines.
- The Lock Screen card cut its second line. It may use two, and a clock under an hour takes less room.
- The Lock Screen check (`scripts/widget-check`) taps each size by its own name. Before, its tap fell between two sizes.

A brand takes the version and makes a new app build. Nothing changes on the server.
