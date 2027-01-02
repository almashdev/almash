-- Letters to the press and to businesses: the first words (kit outreach, src/outreach/README.md). Paste into the migration after outreach.sql.tmpl.
-- Every kind is off until an Admin has read its sample. Facts were read on the brand's own pages on January 2, 2027: read those pages again when they change.
insert into app.outreach_kind (kind, label, sort, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts) values
('press', 'Newspapers and blogs', 1, 'growth', false,
 'Local newspapers, neighbourhood news sites and blogs in Canada that write about local business, sports clubs, events or design. Use the newsroom, tips or editor address. Never a student paper, a site that sells posts, or a writer''s private address.',
 array['We are writing because {{organization}} publishes news for readers in Canada.', 'We are writing because {{organization}} writes about small brands or events.'],
 'Answer only what our public pages say, and give the page. Never invent a figure, a customer or a quote, and never pay for a post. When they want an interview or a picture, hand back to a person with the whole story.',
 'For {{organization}}: how custom shirts are made, and how to choose the right print',
 $t${{hello}}

{{opening}}

{{brand}} makes custom merch in Canada: screen printing, embroidery and direct-to-film printing. A customer approves a proof before anything is printed, and the order ships across Canada.

If you write about clubs, events or small brands that need merch, a person here answers your questions by email. What we do is described here:
{{site}}/about

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week: how custom shirts are made, and how to choose the right print. If it fits your readers, the details are here:
{{site}}/about

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "screen printing, embroidery and direct-to-film printing", "page": "/about"}, {"say": "approves a proof before anything is printed", "page": "/about"}, {"say": "ships across Canada", "page": "/about"}]$t$::jsonb),
('print_shop', 'Print shops', 2, 'ops', false,
 'Independent print and embroidery shops in Canada with their own website that print for other companies. Never a chain''s head office.',
 array['We are writing because {{organization}} prints garments.', 'We are writing because {{organization}} does embroidery.'],
 'Treat them as a shop that may print for us, never as a customer. Answer from /for-print-shops and send them to its application. Write no price per piece: the shop sets it. Approval is done by a person.',
 'Paid print jobs for {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} sells custom merch in Canada and sends the printing to partner shops.

- You get paid jobs that match your methods, your area and your capacity.
- The blank garments are delivered to you.
- You set your price per piece.
- You are paid by Interac e-Transfer for every shipped job.

We do not promise a number of jobs. The application is here:
{{site}}/for-print-shops

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about paid print jobs. You set your price per piece, and the blanks are delivered to you:
{{site}}/for-print-shops

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "jobs that match your methods, your area and your capacity", "page": "/for-print-shops"}, {"say": "The blank garments are delivered to you", "page": "/for-print-shops"}, {"say": "You set your price per piece", "page": "/for-print-shops"}, {"say": "You are paid by Interac e-Transfer for every shipped job", "page": "/for-print-shops"}]$t$::jsonb),
('partner', 'Clubs, schools, events and agencies', 3, 'sales', false,
 'Sports clubs, leagues, schools, event organizers and small agencies in Canada that order shirts or uniforms for their people and show a business email.',
 array['We are writing because {{organization}} has members who wear its name.', 'We are writing because {{organization}} organizes events.', 'We are writing because {{organization}} designs for its clients.'],
 'They may want to order or to be a partner: ask which when it is not clear. Answer from /partners or our product pages. Write no percentage and no price: the page or the quote shows it. When they want other terms, hand back to a person with the whole story.',
 'Shirts for the people of {{organization}}',
 $t${{hello}}

{{opening}}

{{brand}} makes custom shirts, hoodies and hats in Canada. You approve a proof before anything is printed.

If your people order with your own link, you earn a share of each order. You hold no stock.

The share and the sign-up are here:
{{site}}/partners

Questions are welcome: reply to this email.

{{brand}}$t$,
 $t${{hello}}

We wrote to {{organization}} last week about shirts for your people and a link of your own. The details are here:
{{site}}/partners

We will not write about this again.

{{brand}}$t$,
 $t$[{"say": "You approve a proof before anything is printed", "page": "/about"}, {"say": "you earn a share of each order", "page": "/partners"}, {"say": "You hold no stock", "page": "/partners"}]$t$::jsonb);
-- a question to an editor sells nothing; every other letter does, and says so to the United States
update app.outreach_kind set advert = false where kind = 'press';
