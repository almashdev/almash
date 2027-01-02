-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_story (slug, title, pitch, article, sources, good_until) values
('toronto-short-stay-rules', 'Renting out your Toronto home for a few nights: the rules first',
 'It explains who may host, how many nights are allowed and what must be registered, with the City''s own pages as the source.',
 $t$Renting out a home for a few nights sounds simple. In the City of Toronto it comes with rules, and it is easier to read them before the first guest than after the first fine.

Only your own home. A short-term rental is a stay of less than 28 days in a row. The home must be your principal residence, the place where you live, and you can have only one. A second condo bought to rent by the night does not qualify.

The whole home or some rooms. An entire home can be rented for up to 180 nights in a calendar year. Up to three bedrooms in the home you live in have no night limit. You choose one of the two when you register.

Register first. You register with the City before you rent, pay a fee that is not refundable, and renew every year. Your registration number must be on every advertisement.

There is a tax. The Municipal Accommodation Tax applies to stays of less than 28 days. The host collects it from the guest and reports to the City every quarter, even for a quarter with no stays.

Keep records. The City can ask for the records of each stay for three years.

Tenants can host in the home where they live. The City advises them to get the landlord's consent in writing and to check the lease. In a condo, read the building's bylaws first: they can stop short-term rentals.

Other cities in the region have their own rules. The City's pages are the rule; this is a plain summary, not legal advice.

Disclosure: Boook, which wrote this article, lists small stays and manages them for their owners.$t$,
 array['https://www.toronto.ca/community-people/housing-shelter/rental-housing-rights-information/short-term-rentals/short-term-rental-operators-hosts/', 'https://www.toronto.ca/services-payments/property-taxes-utilities/municipal-accommodation-tax/rates-and-exemptions/'], '2027-06-30');
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', true,
 'Local newspapers, neighbourhood news sites and blogs in or near the Greater Toronto Area that write about housing, real estate, travel or city rules. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} publishes news for people in or near the Greater Toronto Area.', 'We are writing because {{organization}} writes about housing or real estate.', 'We are writing because {{organization}} writes about travel in Ontario.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'An article for {{organization}}: {{story_title}}',
 $t${{hello}}

{{opening}}

We wrote a short article your readers may find useful. {{story_pitch}} You may publish it at no charge, whole or shortened, with our name as the writer.

{{article}}

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We sent {{organization}} an article last week: {{story_title}}. You may publish it at no charge. If it is not for you, no answer is needed.

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "with our name as the writer", "page": "/guides/toronto-short-term-rental-rules"}]$t$::jsonb),
('host_business', 'Small stays, boats and chauffeurs', 2, 'sales', false,
 'Small motels, inns, cottage owners with a business, boat and jet ski operators and chauffeur services in Ontario with their own website and a business email. Never a chain''s head office, never one we already asked for a page through our own supplier letters.',
 array['We are writing because {{organization}} rents out rooms or a small stay.', 'We are writing because {{organization}} takes people out on the water.', 'We are writing because {{organization}} drives customers with a chauffeur.'],
 'Treat them as an owner who may post, never as a guest. Answer from /post-a-listing and send them to it. Promise no bookings. When they ask about management or other terms, hand back to a person with the whole story.',
 'A page for {{organization}} on {{brand}}',
 $t${{hello}}

{{opening}}

{{brand}} is a website where people book small stays, boats and chauffeurs. You can post yours.

- Posting costs nothing.
- You set the price and the calendar.
- You get an email for each request and answer it yourself.

We do not promise a number of bookings. It depends on your place, your price and the season.

Post it here:
{{site}}/post-a-listing

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about a page on our site. Posting costs nothing, and you set the price and the calendar:
{{site}}/post-a-listing

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "Posting costs nothing", "page": "/post-a-listing"}, {"say": "You set the price and the calendar", "page": "/post-a-listing"}, {"say": "You get an email for each request", "page": "/post-a-listing"}]$t$::jsonb),
('referral_partner', 'Referral partners', 3, 'sales', false,
 'Real estate agents, cleaning companies for short stays and concierges in the Greater Toronto Area with their own website. Never a competitor that manages stays.',
 array['We are writing because {{organization}} works with people who own homes or condos.', 'We are writing because {{organization}} looks after homes for their owners.'],
 'Treat them as a referral partner, never as a guest. Answer from /partners and send them to its sign-up. Write no percentage: the page shows it. When they want other terms, hand back to a person with the whole story.',
 'For {{organization}}: guests and owners you know, and {{brand}}',
 $t${{hello}}

{{opening}}

{{brand}} manages small stays for their owners in the Greater Toronto Area: the listing, the guests, the cleaning and a monthly statement. Guests book them on our website. For a guest you send, you earn a share of the nightly revenue of each finished stay. For an owner you send, you earn a set amount when the first property goes live.

You get your own link and a private page that shows what came of it.

The amounts and the sign-up are here:
{{site}}/partners

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about guests and owners you know. The partner page shows what you earn and how it is paid:
{{site}}/partners

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "the listing, the guests, the cleaning and a monthly statement", "page": "/list-your-property"}, {"say": "you earn a share of the nightly revenue of each finished stay", "page": "/partners"}, {"say": "you earn a set amount when the first property goes live", "page": "/partners"}, {"say": "You get your own link and a private page", "page": "/partners"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
