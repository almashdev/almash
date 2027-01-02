# @almash/kit/learn
User guides per portal, the staff training academy and the investor deck: content in the repository, built and checked by `almash-learn` (bin/learn.mjs), loaded into the database by generated content migrations (sql/learn.sql.tmpl, `app.learn_seed`), shown by the screens in `./ui` (server components, plain forms) with `./learn.css`.
`sql/learn-new-section.sql.tmpl` (after learn.sql.tmpl, before the next content migration): a new section never locks out staff who had finished.
Wire up: `learn.config.json`, the tables migration (`almash-learn sql`), a content migration (`almash-learn migration`), the pages and server actions, the portal navigation and, if wanted, the gate in the staff layout. Step by step: docs/kit/guides-academy-deck.md in the platform repository.

## The release check (REQ-127)
`almash-learn check` also compares the repository with its base: where the branch left `origin/main`; on main, the last `r*` or `release*` tag, or the commit before. With no base it fails in CI (check out with `fetch-depth: 0`) and is a notice elsewhere. `release.ts` has the code.

A screen changed when a `page.tsx` route was added or removed, or a label (text that starts with a capital letter) in the `ui` folders of `learn.config.json` was added or removed. Then the same change needs:

| Need | Met by | Opt-out line |
|---|---|---|
| Guide | a changed file in `docs/guides/src` | `Guide: none, <reason>` |
| What's new | a new `release` in `src/features/whats-new/notes.ts` | `What's new: none, <reason>` |
| Investor deck | a new or changed release note in `docs/releases` | `Deck: none, <reason>` |
| Academy, only when a section still names a removed label | the section's text corrected | `Academy: none, <reason>` |

An opt-out is a line of its own in a commit message or in the changed release note; without a reason it fails. An academy section whose slug disappears always fails: staff who passed it would do it again. Change the content and keep the slug.

Optional in `learn.config.json`: `releaseIgnore`, routes (`"/blog"` and all under it, `"/"` for the home page only) and files or folders (`"src/server"`) that ask for nothing; `whatsNew`, another notes file. Labels inside the installed kit are not compared: a kit bump that changes a screen needs its notes by hand.
