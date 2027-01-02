-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in or near the Greater Toronto Area that write about local business, money, home or the environment. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} publishes news for people in or near the Greater Toronto Area.', 'We are writing because {{organization}} writes about saving money or owning less.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: renting things from neighbours in place of buying them',
 $t${{hello}}

{{opening}}

{{brand}} is a marketplace to rent things from people nearby. It started in the Greater Toronto Area. Most homes hold things that are used a few days a year. The owner lists them, sets the price and answers every request.

The name has two meanings: in Arabic it comes from the root of renting, and in English a door left ajar is slightly open.

If this is of use to your readers, a person here answers your questions by email. What we do is described here:
{{site}}/about

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: renting things from neighbours in place of buying them. If it fits your readers, the details are here:
{{site}}/about

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "Most homes hold things that are used a few days a year", "page": "/about"}, {"say": "It started in the Greater Toronto Area", "page": "/about"}, {"say": "sets the price and answers every request", "page": "/about"}, {"say": "in Arabic it comes from the root of renting", "page": "/about"}]$t$::jsonb),
('equipment_owner', 'Businesses with equipment that stands still', 2, 'sales', false,
 'Businesses in Ontario that own tools, cameras, event, camping or sports equipment that stands still part of the time and that show a business email. Never a rental shop that already has a page on our site: it gets our invitation. Never a private person.',
 array['We are writing because {{organization}} owns equipment for its own work.', 'We are writing because {{organization}} runs events and owns the equipment for them.'],
 'Treat them as someone who may list items, never as a renter. Answer from /list-your-items and /trust-and-safety and send them to the short form. Promise no earnings. When they want other terms, hand back to a person with the whole story.',
 'Equipment at {{organization}} that stands still',
 $t${{hello}}

{{opening}}

{{brand}} is a marketplace where people rent things from owners nearby. If some of your equipment stands still part of the time, you can list it.

- Listing costs nothing. We keep a commission only when you earn.
- You set the price and the rules, and you answer every request.
- Your phone number and email stay private.
- Both sides take photos at pickup and at return.

You rent your own items out: we do not own, store, deliver or insure them. What you earn depends on the requests, so we do not promise an amount.

How it works, with a short form:
{{site}}/list-your-items

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about equipment that stands still. Listing costs nothing, and you answer every request yourself:
{{site}}/list-your-items

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "Listing costs nothing", "page": "/list-your-items"}, {"say": "We keep a commission only when you earn", "page": "/list-your-items"}, {"say": "You set the price and the rules, and you answer every request", "page": "/list-your-items"}, {"say": "Your phone number and email stay private", "page": "/trust-and-safety"}, {"say": "Both sides take photos at pickup and at return", "page": "/trust-and-safety"}, {"say": "we do not own, store, deliver or insure them", "page": "/about"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
