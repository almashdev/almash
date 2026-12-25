---
title: Almash site admin guide
blurb: Settings, the academy, the investor deck and the owner's pages in the hub: what only an Admin does.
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
5. Someone who had finished their path before a new section was added keeps their portal. The new section shows as open for them to take, and the gate does not ask for it.
6. To fix a lesson or a question, open the section, change it and press **Save lesson** or **Save question**. The section is then marked **Edited here** and later updates from the repository keep your edit.

> Good to know: Quizzes are marked in the database. The right answers never reach a staff member's browser.

## Present the investor deck {#deck}
> blurb: The slides and the investor updates written from each release.

1. Open **Investor deck**.
2. The slides come from the repository. Every figure on a slide names where it comes from; a value without a source is never shown.
3. **Investor updates** are written from the release notes, newest first. Each release note adds one update.
4. To change a slide, ask a developer: slides change through the repository so every version is kept.

## Bring a new person on {#onboarding}
> blurb: Three steps in the hub, with reminders that send themselves.

1. Invite the person on the hub's **Staff** page (the owner) or press **Hire** for a candidate. Give them a role in each business they work for.
2. They open **Welcome** in the hub: sign the agreement, finish the academy, join the team group.
3. The hub emails a reminder 1, 2 and 4 days after they join while the agreement is open. After they sign, the same days are counted again for the academy.
4. Follow everyone under **People on the way**. Press **Tag as member** once they are in the team group.

The owner sets the group links with **Set the group links**.

## Run the weekly staff meeting {#meeting}
> blurb: The slides build themselves from the hub's records.

1. In the hub, open **Staff meeting** and press **Change the schedule** for the day, the time and how the call is held. Calendar invites go out by email by themselves.
2. During the week, press **Add a tech update** for each change the team should know. It also shows on the hub's What's new page.
3. Before the meeting, press **Choose the top incident** if the automatic pick is not the right one, then **Rebuild the slides**.
4. In the call, an Admin presents and the slides move for everyone.
5. **Last meetings (Admin)** shows how many people joined.

> Good to know: This deck is for staff. The investor deck is a separate page, here on the site.

## Switch on the customer login {#customer-login}
> blurb: One Almash sign-in for customers. The owner decides, business by business.

Every business starts with it off. In the hub it is now switched on for Ajar, the first one. Ajar's website shows the button only when its own setting is on too.

1. Check with a developer that the business's website has the Almash button and its return page live.
2. In the hub, open **Businesses** and check that the login is on for the whole hub: the button at the top then says **Switch off the customer login**.
3. On that business's card, press **Customer login on** and confirm.
4. Sign in once yourself on that website to see that it works.

To stop it, press **Customer login off** on the card, or switch it off for every business at the top. Each website's own sign-in keeps working.

> Watch out: Switch it on only after the website is ready. In the other order customers reach a page that does not exist.

## Switch on an agent {#agents}
> blurb: Training first, then the switch.

1. In the hub, open **Agents**. **Training** shows how many quizzes the agent has passed.
2. Press **Set up**: choose the staff account only this agent uses, how many items it may take in an hour, and any extra note.
3. Tick On. The hub refuses while a quiz is still open.
4. Read its items under **Every item**. Press **Retry** for one that failed.

> Good to know: A changed lesson in a business's academy voids that quiz. The agent then waits until it has passed again.

## Free and paid plans for white label sites {#plans}
> blurb: What the shared plans are, and where they are managed.

Some businesses give their partners a site or a page of their own. The shared platform has a free plan and a paid plan for them.

| | Free plan | Paid plan |
| --- | --- | --- |
| Address | On the business's own domain | The partner's own domain, with its certificate |
| "Powered by" line | Shown | Not shown |
| Number of items | A limit | No limit |
| Logo in emails | The business's | The partner's own |

This is the standard set. Each business offers only the parts it has built, and sets its own prices and limits as settings.

1. Plans are managed in that business's own Admin portal, never in the hub.
2. A paid plan renews by itself. When a card is refused, the plan has days of grace before it ends.
3. When a plan ends nothing is deleted. The partner goes back to the free plan.

> Note: A business has plans only once its own release adds them. If you do not see them in its Admin portal, it does not offer them yet.

## If something goes wrong {#trouble}
> kind: reference
> blurb: The usual problems on Admin pages.

| What you see | What to do |
| --- | --- |
| **Settings** shows a message instead of the settings | Your role is not Admin in the hub. Ask the owner |
| A saved setting does not show on the site | Pages are cached for a short time; check again after a minute |
| A staff member says the academy blocks them | The gate is on. Check their **Progress** or turn the gate off under **Pass mark and gate** |
| A quiz question is wrong | Fix it in **Academy setup**, then tell a developer so the repository gets the same fix |
| A customer lands on a missing page after the Almash login | Press **Customer login off** for that business and tell a developer |
| The deck shows an old update | A new release note has not been built yet. Ask a developer |
