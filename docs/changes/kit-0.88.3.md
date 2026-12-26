# Kit 0.88.3: voice never cuts a long text (REQ-112)

`joinSpoken` cut the whole box at 4,000 letters when the box had no limit of its own, so words spoken into a long lesson or a long email took the end of the text away. It now adds the words up to the limit of the box, and never takes away what is there. A full box stays as it is.

A brand does nothing but take the version.
