# Guides, academy and investor deck: how a business adds content

Kit 0.1.6, module `@almash/kit/learn`. Every business repository has the same three things wired in:

- **User guides**, one per portal (staff, admin, a customer portal...), written in Markdown, shown on the staff portal's **Guide** page.
- **The academy**: training paths per staff role, each path a list of sections; a section has lessons and a quiz of at least 5 questions. A quiz passes at 80% by default. Passing a section opens the next one. Staff see it on the **Academy** page; an Admin changes the pass mark, turns the gate on or off, edits lessons and questions and sees everyone's progress on **Academy setup**.
- **The investor deck**: slides from a typed data file, plus investor updates written automatically from the release notes. Owner and Admin only, on the **Investor deck** page.

Content lives in the repository (GitHub is the source of truth). It reaches the database through generated, numbered content migrations, exactly like any other database change. You never write SQL for content.

## The short version for a content writer

1. Edit the files below (guides in Markdown, academy in JSON, deck in TypeScript).
2. `npm run learn:build` (regenerates the guide JSON and the investor updates).
3. `npm run learn:migration` (writes the next `NNNN_learn_content.sql` when guides or academy changed; it also moves the schema marker, in the migration and in `src/lib/schema-marker.ts`, to that number). If the repository generates database types (`npm run db:types` or `npm run types`), run it next: the types file names the schema number.
4. `npm run learn:check` (must say `learn check passed`), then the repository's full check.
5. Commit the sources, the generated JSON and the new migration together, with the change record the repository keeps for every migration (`docs/changes/`, in that repository's naming), and update any pinned schema number in its database tests (ajar, tokenrocket and the almash site pin it in their database tests).

The repository's full check runs `learn:check`, so a guide naming a button that no screen shows, a quiz with 4 questions, a figure with no source, a long dash, or content that was changed without a new migration all fail the build.

## Where everything is

All paths are relative to the business repository root and set in `learn.config.json` (one exception: almash keeps its site in `site/`, so its paths start there).

| What | File | Generated? |
|---|---|---|
| Configuration | `learn.config.json` | no |
| Guide sources, one per portal | `docs/guides/src/<portal>.md` | no, you write these |
| Guide JSON (what the migration loads) | `docs/guides/content/<portal>.json` | yes, `learn:build` |
| Screenshots for guides | `public/guides/<portal>/<name>.png` (any path under `public/`) | no |
| Academy paths | `docs/academy/paths.json` | no |
| Academy sections (lessons and quiz) | `docs/academy/sections/<slug>.json` | no |
| Deck slides | `src/content/deck.ts` | no |
| Investor updates | `src/content/deck-updates.json` | yes, `learn:build`, from `docs/releases/*.md` |
| Content migrations | `db/migrations/NNNN_learn_content.sql` | yes, `learn:migration` |
| Tables and functions | `db/migrations/NNNN_learn.sql` (once, from `sql/learn.sql.tmpl`) | already done |

The npm scripts run `node --experimental-strip-types --no-warnings packages/kit/bin/learn.mjs <build|migration|check|sql>`.

## Guides

One Markdown file per portal. The file name is the portal code (`staff.md`, `admin.md`, `customer.md`). It starts with a front matter block:

```
---
title: Staff guide
blurb: Your queue, your screens and how to do each task.
audience: staff
sort: 1
---
```

`audience` is who reads it, comma separated: staff role codes (the values of the staff table's `role` column, listed under `roles` in `learn.config.json`), `staff` for every staff member, or `public` for anyone (a customer portal's guide; the business shows it with `learn.publicGuide(portal)` on a public help page). An Admin reads every guide.

Each `## ` heading starts a section. `{#slug}` after the heading fixes its address; otherwise it is made from the title. Optional lines right under the heading:

```
## Answer a new request {#new-request}
> kind: chapter
> blurb: What to do when a request comes in.
```

`kind` is `start` (the first steps), `chapter` (the default) or `reference` (tables to look things up).

The body uses the kit's guide Markdown:

- `1. step` numbered steps, `- item` bullets, `### Small heading`
- `**Button label**` for anything to press or open: write the label exactly as the screen shows it
- `` `example.test/address` `` for an address or a value to type, `*italic*`, `[text](/path)` or `[text](https://...)`
- `> Tip: text` (also `Good to know:`, `Note:`) grey box; `> Watch out: text` (also `Important:`) red box
- tables with a header row: `| Column | Column |` then `| --- | --- |`
- screenshots (optional): `![caption](/guides/staff/queue.png "phone; size: 390 845; pins: 1 45 30; boxes: 10 20 30 5; address: example.test/staff")`. `phone` draws a phone frame (otherwise a browser frame with `address`), `size` is the image's width and height, `pins` are numbered dots at x% y%, `boxes` are highlight rectangles at x% y% w% h%. Right after a list of steps, the screenshot sits beside (phone) or below (desktop) the steps.
- `:::flow` ... `:::` numbered stages in a row (each line `Title | what happens`); `:::phones` ... `:::` phone screens side by side

Nothing the author types becomes raw HTML: everything is escaped.

**The upkeep check.** Every bold label in a guide must be on a screen: `learn:check` reads every string, JSX attribute value (`label="Snooze a day"`) and JSX text in the folders under `ui` in `learn.config.json` (and the kit's own guide and academy screens) and fails on a bold label it cannot find, naming the file and section. Fix the guide to use the label the screen shows. Bold words that are emphasis (never, only, first, a number, a price) are skipped; anything else that is not a label (a keyboard key) goes in `ignoreLabels` in `learn.config.json`.

## Academy

`docs/academy/paths.json`:

```json
{
  "paths": [
    { "code": "sales", "title": "Sales", "blurb": "What every sales rep needs in week one.", "roles": ["sales"], "sections": ["first-call", "quotes"] }
  ]
}
```

`roles` are staff role codes from `learn.config.json`. `sections` lists section slugs in the order they open. A section may be on several paths (for example a policy every role needs): passed once, it counts on each.

`docs/academy/sections/<slug>.json`:

```json
{
  "slug": "first-call",
  "title": "Your first call",
  "blurb": "Greet, find the customer, write it down.",
  "lessons": [
    { "title": "Greeting", "scenes": [
      { "caption": "Answer with your own name and the business name.", "say": "Optional words read aloud.", "points": ["Smile", "Speak slowly"] },
      { "caption": "Look the caller up by phone number.", "image": { "src": "/guides/staff/lookup.png", "alt": "The lookup box" } }
    ] }
  ],
  "questions": [
    { "prompt": "How do you answer the shared line?", "options": ["With your own name", "With a number", "With the owner's name"], "answer": 0, "explain": "Callers hear who they are talking to." }
  ]
}
```

Rules the check enforces: at least one lesson, every scene has a caption, at least 5 questions, 2 to 6 options per question, `answer` is the index of the right option counted from 0, no two options alike, slugs are lower case letters, digits and `-`. Quizzes are graded in the database; the right answers never reach a staff member's browser.

A section with `"placeholder": true` is scaffolding: the check reports it as a notice and the migration leaves it out. Delete that line once the section has real lessons and 5 questions.

**Pass mark and gate.** The pass mark is 80% unless an Admin changes it on **Academy setup** (50% to 100%). The gate is off by default. When an Admin turns it on, a staff member who has not passed every section of their role's paths can open only the academy and the guide. Admins are never gated.

**Edits in the portal.** An Admin can edit a section's title, lessons and questions on **Academy setup**. The section is then marked **Edited here** and later content migrations keep that edit (the migration's result lists it under `kept_edited`). To bring the repository's text back, copy the edit into the JSON file, or ask a developer to clear the section's `edited_at`.

## Investor deck

`src/content/deck.ts` exports `deck` typed as `Deck` from `@almash/kit/learn`:

```ts
import type { Deck } from '@almash/kit/learn';
export const deck: Deck = {
  business: 'Business name',
  title: 'Business name: investor deck',
  asOf: '2026-12-01',
  slides: [
    { kind: 'title', title: 'Business name', subtitle: 'One line about what it does.' },
    { kind: 'points', title: 'What we built', points: ['First point', 'Second point'] },
    { kind: 'text', title: 'Why now', body: 'A short paragraph.' },
    { kind: 'figures', title: 'Traction', figures: [{ label: 'Bookings in October', value: '42', source: 'Admin > Bookings, 2026-10' }] },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
```

Every slide may have `note` (speaker notes, shown small). Every figure must name its `source`: never put a number on a slide that cannot be traced, and never invent stats, prices, reviews or testimonials.

**Investor updates** are written from `docs/releases/*.md`, newest first by file name: the `# ` title, the first `YYYY-MM-DD` date in the note, the first paragraph as the summary, and up to six points from the first table or list. To give investors a different summary than the developers' paragraph, add one line anywhere in the release note: `Investor update: what changed, in one or two plain sentences.` Run `npm run learn:build` after a new release note; the check fails until the updates file is current.

## The checks, in one place

`npm run learn:check` (part of the full check):

- every guide source parses (front matter, unique section slugs, kit Markdown warnings)
- `docs/guides/content/*.json` and `src/content/deck-updates.json` match their sources
- the newest content migration holds the current guides and academy (otherwise: run `learn:migration`)
- the academy rules above, the deck rules above
- every bold label in a guide is on a screen
- no long dash anywhere in guides, academy or deck (write a comma, a colon or two sentences)
- a change to the screens comes with its guide, a What's new note and a release note, and no academy section disappears (REQ-122; the rules and the opt-out lines are in packages/kit/src/learn/README.md)

The repository's text check and migration guard apply too: content migrations are never edited once committed; a change is always a new migration.

## For developers: what each repository has

- `learn.config.json`: roles, folders and the staff table placeholders for the SQL template.
  Two options for stricter databases under `sql`: `tableSelect: false` (the server role gets no select on the learn tables; zillions, cleanguys, ajar, piggybank, almash) and `entry: "public.learn"` (one pinned entry function dispatches to the `app.learn_*` functions, which then lose their direct grant; cleanguys uses `public.learn`, ajar `app.learn`). A repository whose database tests pin the server role's callable functions lists the learn functions (or the entry) there.
- Migrations: `NNNN_learn.sql` (from `almash-learn sql`: tables `app.guide`, `app.guide_section`, `app.academy_path`, `app.academy_section`, `app.academy_path_section`, `app.academy_lesson`, `app.academy_question`, `app.academy_lesson_view`, `app.academy_attempt`, `app.learn_setting`; functions `app.learn_*`) and the content migrations.
- Pages (repositories that import the kit through the `@kit/*` path alias, almash and piggybank, use `@kit/learn/index.ts`, `@kit/learn/ui.tsx` and `@kit/learn/learn.css`): the staff portal's guide and academy pages, the academy setup page and the investor deck page, each a few lines calling `createLearn(rpc)` from `@almash/kit/learn` and a screen from `@almash/kit/learn/ui`, with `@almash/kit/learn/learn.css`.
- Server actions: the quiz, lesson read and setup forms, parsed with `parseQuiz` and `parseAdminChange`; the staff id always comes from the session.
- Navigation: Guide and Academy for every staff role; Academy setup and Investor deck for Admins.
- The gate: the staff layout calls `learn.gate(staff.id)` and, when blocked, sends any page other than the academy and the guide (`gateAllows`) to the academy.
