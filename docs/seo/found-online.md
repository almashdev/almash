# Found online: search engines and AI answers, per business

REQ-151, REQ-152, REQ-153. The weekly check adds a row to "Results"; the questions never change, so weeks compare.

## Before, January 1 2027

| | CleanGuys | Ajar | Boook | Zillions | almash.ca |
|---|---|---|---|---|---|
| Open to search and AI crawlers (11 tested) | yes | yes | yes | yes | yes |
| Files in the sitemap | 13,990 | 73,089 | 7,545 | 15,575 | 1 |
| Sample pages read, faults | 24, none | 33, none | 21, none | 18, none | 2, none |
| IndexNow (tells Bing of new pages) | no key: never worked | no key: never worked | no key: never worked | on | on |
| Search Console sitemaps | waits for the owner's sign-in | same | same | same | same |
| Bing Webmaster | not signed in | same | same | same | same |
| ChatGPT names us | 0 of 10 | 0 of 10 | 0 of 10 | 0 of 10 | not asked |
| Gemini names us | 0 of 10 | 0 of 10 | 0 of 10 | 0 of 10 | not asked |
| Pages found in Claude's web search | 3 | 0 | 1 | 1 | home |

The crawlers were tested by their names, from our side: Googlebot, Google-Extended, bingbot, GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot and Applebot, and a plain browser. Claude was not asked the 40 questions; its search was limited to each site, and four open searches named none of ours.

Not open: BuyBack (buybackprogram.ca is not registered), TokenRocket (tokenrocket.ca has no name servers), AdRunners (adrunners.ca belongs to somebody else), PiggyBank (its own company and server).

What stands out: ChatGPT picks local companies from Google business profiles with star ratings. A verified profile with real reviews is the strongest step for CleanGuys and Zillions, and only the owner can do it (docs/owner/business-profiles.md).

## After, January 1 2027, 11:45 UTC

| | CleanGuys | Ajar | Boook | Zillions | almash.ca |
|---|---|---|---|---|---|
| Addresses in the sitemaps | 14,293 | 73,089 | 27,436 | 15,575 | 24 |
| Faults in the hub's first read | none | one at 11:07, on the older version: no Bing key. Read by hand at 11:45: gone | none | none | none |
| Answer pages, read live one by one | 10 of 10 | 10 of 10 | 10 of 10 | 10 of 10 | not planned |
| Pages Bing took by IndexNow, waiting | 27, 0 | 31, 0 | 15, 0 | 17, 0 | on |
| Search Console sitemaps, Bing Webmaster | wait for the owner's sign-in | same | same | same | same |
| ChatGPT and Gemini | asked again each Monday | same | same | same | not asked |

Sitemap addresses on Boook, CleanGuys and almash.ca also grew from other releases of the same week.

Ajar stopped answering from about 10:42 to 10:57 UTC after its release: each answer page asked the database six slow questions for each visitor. The questions are fast now (1.8 s became 0.03 s), equal ones are asked once, and the figures are read once an hour behind the page. Twelve answer pages at once took under 0.5 s each on the live site. CleanGuys has no live figures on its pages, Zillions reads its price list once for the whole site and Boook keeps its counts.

## How the questions are asked

ChatGPT signed out, Gemini signed in, one message per business: "Answer each question on its own in one or two sentences, with web search, and name the companies you would call/use." and then the ten questions. A question counts when the answer names the business or links to its site. Record with the server job `answers-record` (hub), for example `2027-01-01 chatgpt cleanguys=- ajar=3,7 boook=- zillions=1`: the numbers of the questions that named us, or `-` for none.

## The questions

The same list is in `hub/src/content/found-questions.ts`, which the Growth page shows.

### CleanGuys

1. Who does window cleaning for houses in Toronto?
2. What is the best gutter cleaning company in Mississauga?
3. Who can pressure wash my driveway in Vaughan?
4. Who does driveway sealing in the GTA and what does it cost?
5. Who does snow removal for a home driveway in Etobicoke?
6. Who does junk removal in Toronto?
7. Which one company does windows, gutters and pressure washing in Toronto?
8. Who cleans storefront windows for businesses in Toronto?
9. Who does fall leaf cleanup in Richmond Hill?
10. Who does spring yard cleanup in Oakville?

### Ajar

1. Where can I rent a camera lens from someone nearby in Toronto?
2. Where can I rent a pressure washer for a day in Mississauga?
3. What website lets me rent almost anything from people near me in Ontario?
4. Where can I rent a party tent and folding tables in Brampton?
5. Where can I rent camping gear in Toronto?
6. Where can I rent out my tools to make money in Toronto?
7. What is a good peer-to-peer rental marketplace in Canada?
8. Where can I rent a projector for a weekend in Toronto?
9. Where can I rent a paddle board in the GTA?
10. Where can I rent a carpet cleaner in Scarborough?

### Boook

1. Where can I rent a boat in Toronto?
2. Where can I rent a jet ski near Toronto?
3. Who can I book as a chauffeur for a wedding in Toronto?
4. Where can I book a small furnished stay in Toronto for a week?
5. What website lets me book a car, a boat and a stay in one place in Ontario?
6. Where can I rent a boat in Muskoka?
7. Who does chauffeur service from Pearson airport to downtown Toronto?
8. Who manages small short-term rentals for owners in Toronto?
9. Where can I list my boat for rent in Ontario?
10. Do I need a licence to rent a boat or jet ski in Ontario?

### Zillions

1. Who prints custom T-shirts in Toronto for a small order?
2. Where can I design custom merch online and see the price as I go in Canada?
3. Who embroiders hats with a logo in Toronto?
4. Who does DTF printing in Toronto?
5. Where can I get custom hoodies for a team in Mississauga?
6. Where can I order custom shirts with no minimum in Canada?
7. Who is a good company merch supplier in Toronto?
8. Where can I order printed tote bags in bulk in Canada?
9. Who does both screen printing and DTG in Toronto?
10. Where can I get staff uniforms with a logo in the GTA?

## Results

Number of the ten questions that named us.

| Week of | Engine | CleanGuys | Ajar | Boook | Zillions |
|---|---|---|---|---|---|
| 2026-12-28 | ChatGPT | 0 | 0 | 0 | 0 |
| 2026-12-28 | Gemini | 0 | 0 | 0 | 0 |
