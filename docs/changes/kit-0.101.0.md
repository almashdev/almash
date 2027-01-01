# Kit 0.101.0: every drop-down list can be searched (REQ-137)

The owner, Dec 26 2026: "the drop-down lists, which I've told you several times now to make very searchable, which they're still not".

**What it does.** A press on any drop-down opens one list, the same on every page: a search box on top, words in any order, accents and
capitals ignored, the best fit first. On a computer it stands under the field; on a phone it is a sheet with the field's name and rows a thumb
can hit. Arrow keys, Enter and Escape work, and a letter typed on the field starts the search. A list of five choices or fewer shows no search
box until a letter is typed. The panel takes the colours of the field it opens for, so a dark or white-label page needs nothing.

**How.** One part in the root layout takes over the opening of every `<select>`. The `<select>` stays in the page with its name, value,
`required`, label and `onChange`: no form, page or test changes. Without scripts the browser's own list opens as before.

**A brand takes it in three lines** of `src/app/layout.tsx`:

    import '@almash/kit/select/select.css';            // after the brand's own styles
    import { SelectSearch } from '@almash/kit/select';
    <body> ... <SelectSearch /></body>                 // in every <body> the layout draws, a white-label store too

`almash-component-rules` (in `npm run lint`) fails while a site has a `<select>` and its layout lacks this. A list that must stay the
browser's own carries `data-plain`, with the reason beside it.

**App.** A form list from the site with more than five choices opens a sheet with a search box (`Blocks.tsx`). A brand's own app picker:
show the search from six choices on and filter with `fit(rows, typed, (row) => words)` from `@almash/kit/select/match`, so the app finds what the website finds.

**Also.** `KeepPlace` gives typed words back only to the form about the same record: it compares hidden `id` values too. Before, a row that
came in on top of a list within ten seconds of a refusal could receive the words of another record.

A second reader went over it and found ten points, all put right (a tap on the shade pressed what was under it, see-through fields, a phone on its side, a Close button).

Checked: unit tests (search, place on the screen, rule, KeepPlace), and by hand in a browser on a computer and at phone size: mouse, keyboard,
touch, a list in a window, 900 choices, groups, choices that are off, the axe check. Not checked: Safari on a real iPhone, and the app sheet on a phone.
