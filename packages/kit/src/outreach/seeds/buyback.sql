-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in Canada that write about technology, saving money or the environment. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} publishes news for readers in Canada.', 'We are writing because {{organization}} writes about phones and computers.', 'We are writing because {{organization}} writes about waste and recycling.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: what to do with old phones and laptops',
 $t${{hello}}

{{opening}}

{{brand}} buys used phones, tablets and laptops in Canada. A company that replaces its devices gets one offer for the whole lot, and every device is wiped.

If you write about old devices, a person here answers your questions by email. How it works for companies is described here:
{{site}}/business

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: what to do with old phones and laptops. If it fits your readers, the details are here:
{{site}}/business

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "buys used phones, tablets and laptops in Canada", "page": "/about"}, {"say": "one offer for the whole lot", "page": "/business"}, {"say": "every device is wiped", "page": "/business"}]$t$::jsonb),
('company_devices', 'Companies with old devices', 2, 'sales', false,
 'Offices, schools, clinics, construction companies and retailers in Canada that use many phones, tablets or laptops and show a business email. Never a repair shop or a company that buys devices itself.',
 array['We are writing because {{organization}} gives its people phones or laptops for their work.', 'We are writing because {{organization}} uses tablets or computers with its students or patients.'],
 'Treat them as a company that may sell devices in bulk. Answer from /business and send them to its form. Write no price: the offer shows it for each device. When they ask about data or a contract, hand back to a person with the whole story.',
 'Old phones and laptops at {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} buys used phones, tablets and laptops from companies in Canada.

- You send a rough count, then a list of the devices. You get one offer for the whole lot.
- A courier picks them up when there are enough of them: the page says how many.
- You get one payment and one statement that lists every device.
- Every device is wiped.

Start here:
{{site}}/business

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about old phones and laptops. A rough count is enough for a start:
{{site}}/business

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "You get one offer for the whole lot", "page": "/business"}, {"say": "A courier picks them up", "page": "/business"}, {"say": "one payment and one statement that lists every device", "page": "/business"}, {"say": "Every device is wiped", "page": "/business"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
