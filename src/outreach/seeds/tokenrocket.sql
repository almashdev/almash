-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in Canada and the United States that write about crypto projects, startups or marketing. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} writes about crypto projects.', 'We are writing because {{organization}} writes about startups and marketing.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: what an honest token launch plan holds',
 $t${{hello}}

{{opening}}

{{brand}} is a Web3 marketing agency. We plan token launches and run communities for project teams. We make no promise about the price of a token, a listing or a return, and we do not buy followers.

If you write about how crypto projects present themselves, a person here answers your questions by email. How we work is described here:
{{site}}/how-we-work

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: what an honest token launch plan holds. If it fits your readers, the details are here:
{{site}}/how-we-work

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "is a Web3 marketing agency", "page": "/about"}, {"say": "We make no promise about the price of a token, a listing or a return", "page": "/how-we-work"}, {"say": "we do not buy followers", "page": "/about"}]$t$::jsonb),
('project', 'Crypto projects', 2, 'sales', false,
 'Crypto and Web3 project teams in Canada or the United States with a company name, their own website and a public business email. Never an anonymous project, one that promises returns, or a private person.',
 array['We are writing because {{organization}} is building a Web3 product.', 'We are writing because {{organization}} runs a community for its project.'],
 'Treat them as a possible client. Answer from our service pages and send them to the enquiry form. Never promise a token price, a listing or a return, and give no investment advice. No call: everything goes by email. When they ask for a price, hand back to a person with the whole story.',
 'The launch plan of {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} is a Web3 marketing agency. We help project teams plan a launch and keep a community useful after it.

- You get one proposal with milestones and a price line by line.
- You sign online and follow the milestones in your account.
- We make no promise about the price of a token, a listing or a return.
- We do not buy followers.

How we work, with an enquiry form:
{{site}}/how-we-work

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about your launch or your community. This page shows how we work and what we do not do:
{{site}}/how-we-work

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "one proposal with milestones and a price line by line", "page": "/how-we-work"}, {"say": "You sign online and follow the milestones in your account", "page": "/how-we-work"}, {"say": "We make no promise about the price of a token, a listing or a return", "page": "/how-we-work"}, {"say": "We do not buy followers", "page": "/about"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
