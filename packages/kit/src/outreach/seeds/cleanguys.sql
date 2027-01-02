-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in or near the Greater Toronto Area that write about local business, homes, gardens or property. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} publishes news for people in or near the Greater Toronto Area.', 'We are writing because {{organization}} writes about homes and property.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: what to ask before you hire someone for the outside of a building',
 $t${{hello}}

{{opening}}

{{brand}} looks after the outside of homes and business properties in the Greater Toronto Area. A client gets one written quote. Crews follow a written checklist and take photos before and after the job.

If you write about looking after a property, a person here answers your questions by email. What we do is described here:
{{site}}/commercial

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: what to ask before you hire someone for the outside of a building. If it fits your readers, the details are here:
{{site}}/commercial

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "A client gets one written quote", "page": "/commercial"}, {"say": "Crews follow a written checklist and take photos before and after the job", "page": "/commercial"}]$t$::jsonb),
('property_manager', 'Property managers and businesses', 2, 'sales', false,
 'Property management companies, condo managers, plazas, restaurants, retail chains'' local offices and offices in the Greater Toronto Area with their own website. Never a private person and never a cleaning company.',
 array['We are writing because {{organization}} manages buildings in or near the Greater Toronto Area.', 'We are writing because {{organization}} runs a business with its own storefront or building.'],
 'Treat them as a new client. Answer from /commercial and our service pages, and send them to the quote request. Write no price before we have seen the property. When they ask for a contract, hand back to a person with the whole story.',
 'The outside of the properties of {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} does exterior maintenance for commercial properties across the Greater Toronto Area: restaurants, retail, offices and multi-unit buildings.

- One written quote, and several locations in one request if you have them.
- Flexible scheduling, so your customers are not in the way of the work.
- Crews follow a written checklist with photos before and after.
- An invoice line by line, paid by card, e-transfer or cheque.

Ask for a quote here:
{{site}}/commercial

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about the outside of your properties. You can ask for a written quote here, for one location or several:
{{site}}/commercial

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "One written quote, and several locations in one request", "page": "/commercial"}, {"say": "Flexible scheduling", "page": "/commercial"}, {"say": "Crews follow a written checklist with photos before and after", "page": "/commercial"}, {"say": "An invoice line by line, paid by card, e-transfer or cheque", "page": "/commercial"}]$t$::jsonb),
('crew_company', 'Crew companies', 3, 'ops', false,
 'Small companies in the Greater Toronto Area that do window, pressure, gutter, lawn or snow work with their own crew and website. Never a private person looking for a job.',
 array['We are writing because {{organization}} does outdoor property work with its own crew.'],
 'Treat them as a company that may take jobs from us, never as a client. Answer from /become-a-subcontractor and send them to its form. Write no payout amount: each offer shows it. Approval is done by a person.',
 'Jobs for the crew of {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} sells exterior maintenance across the Greater Toronto Area and gives the jobs to independent crew companies.

- You get jobs by service and area.
- Each offer shows the payout first. There is no bidding, and you choose which to accept.
- Approved payouts go to your bank.
- You need liability insurance and WSIB coverage.

We do not promise a number of jobs. The short application is here:
{{site}}/become-a-subcontractor

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about jobs for your crew. Each offer shows the payout first, and you choose which to accept:
{{site}}/become-a-subcontractor

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "You get jobs by service and area", "page": "/become-a-subcontractor"}, {"say": "Each offer shows the payout first", "page": "/become-a-subcontractor"}, {"say": "There is no bidding, and you choose which to accept", "page": "/become-a-subcontractor"}, {"say": "Approved payouts go to your bank", "page": "/become-a-subcontractor"}, {"say": "You need liability insurance and WSIB coverage", "page": "/become-a-subcontractor"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
