# Kit 0.65.1: older phones, dates and the last footer line (REQ-078)

- `@almash/kit/css/old-browsers`: a PostCSS plugin. Browsers before Chrome 99 and Safari 15.4 drop every rule inside a CSS layer, and Tailwind 4 puts all its rules in layers, so those phones got a page without styles. The plugin adds a copy that only they read. Current browsers skip it, and it adds about 3 KB to the download.
- `@almash/kit/client-error/old-browsers`: the few built-in functions such phones lack.
- `isoDay()` (`@almash/kit/time`): the business day as 2026-12-25. `Intl` with `en-CA` writes 12/25/2026 in Chromium 111 (Samsung Internet 22), and code that reads it as a date breaks. The kit, the hub and its test company use it now.
- `ui/float.css`: room under the page's footer, so its last line scrolls clear of the Chat button.
- Report a bug: the window stands in the middle of the screen, and its grey help lines take their shade from the text colour, not from a brand's `--muted`.
- Guide me: the menu stays inside the window wherever its button sits.
- Lens: masking numbers leaves the positions and sizes of a drawing alone, so heat maps and recordings keep their icons.
- Investor updates: a release title starts with a capital letter after its number is cut.
- The return address after sign-in is checked once more in its final form.
- Hub and almash.ca: scripts for browsers from Chrome 80, Firefox 78 and Safari 13.1. almash.ca headings stay inside a small phone when the text size is doubled.

**A brand adopts it:** install 0.65.1, then
1. `package.json`: `"browserslist": ["chrome >= 80", "edge >= 80", "firefox >= 78", "safari >= 13.1", "ios_saf >= 13.4", "samsung >= 13"]`
2. `src/instrumentation-client.ts`: `import '@almash/kit/client-error/old-browsers';` as its first line
3. with Tailwind 4, in `postcss.config.mjs`: `'@almash/kit/css/old-browsers': {}` after `'@tailwindcss/postcss': {}`
4. every `Intl.DateTimeFormat('en-CA', { timeZone })` or `toLocaleDateString('en-CA', { timeZone })` that is read as a date: `isoDay(t)`
5. a height in `svh` or `dvh` in the brand's own CSS: the same line with `vh` before it

Checked by hand in Chrome 80 and 89 with Boook's pages: home and contact draw in their styles and run without an error. In Chrome 80 the space between items in a flex row is missing, because it has no `gap` there. Rollback: the previous version.
