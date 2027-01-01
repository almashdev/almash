# Kit 0.123.0: three parts every business was missing (REQ-150)

The list of Jan 1 2027 showed the same three gaps in most businesses. Each is built once here.

1. **A failed job stays visible.** Self-healing read only failures of the last two hours, so a job that runs once a day or a week left the list as "gone by itself" before it ever ran again. It now stays until that job's next good run. A failed job that was taken out of the plan is forgotten: `tickWithHeal` takes the full list of jobs as its last argument and hands `report` their names (without it nothing is forgotten, so a run of one job is safe), and `app.heal_tick_report` takes them as a row `{ plan }`.
2. **Emails that were set aside.** `mail-in/MailAside` over `app.inbound_mail_list('aside')`: the reason in plain words, sender, subject and date, newest first, and the button "This is a customer". `app.inbound_mail_customer` (`sql/mail-aside.sql.tmpl`) passes the email on by the same function as the intake, once, with only the words they wrote now (`passMailOn`). `mail-in` `asideRows` is the same list for the app.
3. **Slow pages.** `page-time` `watchPages` times every staff page in the server, with no change to the pages: the route's pattern and the milliseconds, no person. `sql/slow-pages.sql.tmpl` keeps them seven days and makes at most one To do a day, when a quarter of the openings of a page took over 4 seconds, with at least 5 openings.

`sql/todo-admin.sql.tmpl`: a To do of the source `slow_pages` is for Admins. A business that installed it before gives the role in its own `app._slow_pages_todo`.

A brand's steps, in one migration:

1. Self-healing: the patch and the one line in the tick of `packages/kit/src/heal/README.md`. The text was tried on the newest functions of Ajar, Boook, CleanGuys, AdRunners and TokenRocket (the same for all), and of PiggyBank (its variant is there too).
2. Set aside: `packages/kit/src/mail-in/README.md`. For a business with `mail-answer`: Ajar, Boook, CleanGuys, AdRunners and Zillions. AdRunners' `app._mail_lead` files junk words as spam: an email a person passed on must go around that.
3. Slow pages: `packages/kit/src/page-time/README.md`. PiggyBank writes `pb.` for the tables.

Agent instructions: none
What's new: none here, each brand writes its own line
