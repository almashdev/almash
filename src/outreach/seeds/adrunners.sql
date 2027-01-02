-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in or near the Greater Toronto Area that write about local business, shops or marketing. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} publishes news for people in or near the Greater Toronto Area.', 'We are writing because {{organization}} writes about small businesses.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: how small shops share the cost of a flyer run',
 $t${{hello}}

{{opening}}

{{brand}} prints door hangers and flyers and delivers them door to door across the Greater Toronto Area. On each shared run there is one business per industry, so a plumber never shares a door with another plumber.

If you write about small businesses and how they find customers, a person here answers your questions by email. How it works is described here:
{{site}}/how-it-works

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: how small shops share the cost of a flyer run. If it fits your readers, the details are here:
{{site}}/how-it-works

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "prints door hangers and flyers and delivers them door to door across the Greater Toronto Area", "page": "/about"}, {"say": "one business per industry", "page": "/about"}]$t$::jsonb),
('local_business', 'Local businesses', 2, 'sales', false,
 'Businesses in the Greater Toronto Area that serve the homes around them, such as plumbers, dentists, restaurants, salons, gyms and roofers, with their own website. Never a chain''s head office.',
 array['We are writing because {{organization}} serves homes in or near the Greater Toronto Area.', 'We are writing because {{organization}} has a shop that neighbours can walk to.'],
 'Treat them as a new advertiser. Answer from /pricing and /how-it-works, and send them to the slot request. Promise no number of calls or customers. When they ask for a discount, hand back to a person with the whole story.',
 '{{organization}} on the doors around you',
 $t${{hello}}

{{opening}}

{{brand}} prints door hangers and flyers and delivers them door to door. Several businesses share one run, with one business per industry, so nobody in your trade is beside you.

- You pick an area and a slot. The prices are on our website.
- You approve a proof before anything is printed.
- The quote, the signature and the payment are online.

We do not promise a number of calls. It depends on your offer and the area.

The prices are here:
{{site}}/pricing

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about a place on a shared door hanger, one business per industry. The prices are here:
{{site}}/pricing

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "with one business per industry", "page": "/how-it-works"}, {"say": "You approve a proof before anything is printed", "page": "/how-it-works"}, {"say": "The prices are on our website", "page": "/pricing"}, {"say": "The quote, the signature and the payment are online", "page": "/how-it-works"}]$t$::jsonb),
('referral_partner', 'Referral partners', 3, 'sales', false,
 'Print shops, small marketing agencies and business associations in the Greater Toronto Area with their own website.',
 array['We are writing because {{organization}} prints for local businesses.', 'We are writing because {{organization}} helps local businesses find customers.'],
 'Treat them as a referral partner, never as an advertiser. Answer from /partners and send them to its sign-up. Write no fee amount: the page shows it. When they want other terms, hand back to a person with the whole story.',
 'For {{organization}}: advertisers you know, and {{brand}}',
 $t${{hello}}

{{opening}}

{{brand}} prints door hangers and flyers and delivers them in the Greater Toronto Area. If you send us an advertiser, you earn a fee on every slot that runs and is paid in full.

You get a link, a code and a flyer for your counter. Joining costs nothing. A person checks each business first.

The fee and the sign-up are here:
{{site}}/partners

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about advertisers you know. The fee and the sign-up are on this page:
{{site}}/partners

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "you earn a fee on every slot that runs and is paid in full", "page": "/partners"}, {"say": "You get a link, a code and a flyer for your counter", "page": "/partners"}, {"say": "Joining costs nothing", "page": "/partners"}, {"say": "A person checks each business first", "page": "/partners"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
