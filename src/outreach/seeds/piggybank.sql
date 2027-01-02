-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in Canada and the United States that write about crypto, payments or travel. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} compares crypto cards or wallets.', 'We are writing because {{organization}} writes about paying with crypto.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: a crypto card with its fees on one page',
 $t${{hello}}

{{opening}}

{{brand}} is a crypto card that runs from a Telegram bot. You top it up with crypto and pay with it like any card. There is one fee when you top up, and the page with our fees shows it. Our website has no advertising trackers.

It is not an exchange and not an investment product.

If you compare crypto cards, a person here answers your questions by email. The fees are here:
{{site}}/fees

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: a crypto card with its fees on one page. If it fits your readers, the details are here:
{{site}}/fees

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "is a crypto card that runs from a Telegram bot", "page": "/about"}, {"say": "There is one fee when you top up", "page": "/fees"}, {"say": "Our website has no advertising trackers", "page": "/about"}, {"say": "It is not an exchange and not an investment product", "page": "/about"}]$t$::jsonb),
('concierge_business', 'Travel and concierge businesses', 2, 'sales', false,
 'Travel agencies, concierge services and membership clubs in Canada or the United States with their own website whose customers may want to pay in crypto. Only while our licensing page is open.',
 array['We are writing because {{organization}} books travel for its customers.', 'We are writing because {{organization}} arranges services for its members.'],
 'Treat them as a business that may license our concierge, never as a cardholder. Answer from /licensing. Write no price: a person gives it. Never promise that anybody stays anonymous to the law.',
 'Crypto payments for the customers of {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} licenses its concierge software to other businesses. Your customers ask for a service on your own website, see one price and pay in crypto.

- A widget with your offers, in your brand, on the sites you name.
- You set the offers and the prices. We run the software.
- Each payment is matched to the right order.
- One monthly licence fee, invoiced and paid in crypto.

What you get and how it goes:
{{site}}/licensing

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about a concierge in your own brand, paid in crypto. The details are here:
{{site}}/licensing

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "on your own website, see one price and pay in crypto", "page": "/licensing"}, {"say": "A widget with your offers, in your brand, on the sites you name", "page": "/licensing"}, {"say": "You set the offers and the prices. We run the software", "page": "/licensing"}, {"say": "Each payment is matched to the right order", "page": "/licensing"}, {"say": "One monthly licence fee, invoiced and paid in crypto", "page": "/licensing"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
