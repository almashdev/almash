# Kit 0.119.3: what the full simulation found in every site (REQ-149)

- "Speak instead of typing" stood behind every open window and behind the chat, so it could not be pressed there (Report a bug, for one). It now goes into the window of its text box, and above a panel that floats over the page.
- On a touch screen every box has words of 16 px or more (`fx/motion.css`, which every site loads). An iPhone zoomed the whole page in on smaller ones and stayed zoomed.
- Guide me: the list of guides fits a phone. In a site with one-line buttons its names were cut off at the left.
- Chat: Save with an empty contact box says what is missing, the box does not zoom an iPhone in, and the staff list uses the site's own letters.
- `almash-component-rules` (in every brand's lint) refuses a box pattern that no browser accepts: a browser drops the whole rule without a word, so the box checked nothing. Six were found, in Ajar, AdRunners, TokenRocket and CleanGuys.
- A long link-button in the supplier and signing parts breaks inside its box.
- A brand's steps: take the tag. No migration. A box that must keep large digits gets `data-big`.
