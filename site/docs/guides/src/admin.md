---
title: Almash site admin guide
blurb: Settings, the academy and the investor deck: what only an Admin does.
audience: admin
sort: 2
---
## Getting started as an Admin {#getting-started}
> kind: start
> blurb: What an Admin sees that staff do not.

An Admin has every staff page plus three more in the menu: **Settings**, **Academy setup** and **Investor deck**. The database checks the role on every save, so a page an Admin opens is refused to anyone else, and every change is recorded with who made it.

1. Sign in through the hub as usual. Your role comes from the hub.
2. Read the staff guide first: Admins answer enquiries too.
3. Check **Health** once a day: scheduled jobs, alerts, the email queue and the careers feed.

## Change a setting {#settings}
> blurb: Wording, limits and switches the site reads without a deploy.

Settings hold values that change without a new release: the contact phone, wording on the site and similar values. Each is grouped under its heading.

1. Open **Settings**.
2. Find the setting in its group. A tick box is on or off; a list is written with commas between the items.
3. Change the value and press **Save** on that line. The time beside it shows the last change.
4. A red message at the top means the value was refused. Read it, fix the value and save again.

> Watch out: A number setting takes a number only. Write `5`, not `five`.

## Run the academy {#academy-setup}
> blurb: The pass mark, the gate, lessons and questions, and everyone's progress.

Each staff role has a path of short sections. A section has lessons and a quiz; passing it opens the next one.

1. Open **Academy setup**.
2. Under **Pass mark and gate**, set the pass mark (50% to 100%, 80% by default) and press **Save settings**.
3. Turn the gate on when every new person must finish their path before the rest of the portal opens. Admins are never gated.
4. Under **Progress**, see each person's path, the sections passed and their last try.
5. To fix a lesson or a question, open the section, change it and press **Save lesson** or **Save question**. The section is then marked **Edited here** and later updates from the repository keep your edit.

> Good to know: Quizzes are marked in the database. The right answers never reach a staff member's browser.

## Present the investor deck {#deck}
> blurb: The slides and the investor updates written from each release.

1. Open **Investor deck**.
2. The slides come from the repository. Every figure on a slide names where it comes from; a value without a source is never shown.
3. **Investor updates** are written from the release notes, newest first. Each release note adds one update.
4. To change a slide, ask a developer: slides change through the repository so every version is kept.

## If something goes wrong {#trouble}
> kind: reference
> blurb: The usual problems on Admin pages.

| What you see | What to do |
| --- | --- |
| **Settings** shows a message instead of the settings | Your role is not Admin in the hub. Ask the owner |
| A saved setting does not show on the site | Pages are cached for a short time; check again after a minute |
| A staff member says the academy blocks them | The gate is on. Check their **Progress** or turn the gate off under **Pass mark and gate** |
| A quiz question is wrong | Fix it in **Academy setup**, then tell a developer so the repository gets the same fix |
| The deck shows an old update | A new release note has not been built yet. Ask a developer |
