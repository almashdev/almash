// Ready posts for the questions buyers type into a search engine (REQ-112; reference platform REQ-1332): for each question an
// article for the business's own LinkedIn page and a short answer for a place where people ask it (Reddit, Quora). Every answer
// says who wrote it. A person publishes; the hub only keeps where (hub.growth_post). Each fact here stands on the business's
// own site: change it there first. No prices, they change. {site} is the business's address.
export type GrowthPost = { business: string; code: string; question: string; kind: 'article' | 'answer'; body: string };
const both = (business: string, code: string, question: string, article: string, answer: string): GrowthPost[] => [
  { business, code: `${code}-article`, question, kind: 'article', body: article.trim() }, { business, code: `${code}-answer`, question, kind: 'answer', body: answer.trim() }];

export const GROWTH_POSTS: readonly GrowthPost[] = [
  ...both('zillions', 'print-method', 'Screen printing, embroidery, DTF or DTG: which one do I need?', `
Four methods put a logo on a shirt, and the right one depends on three things: the artwork, the fabric and how many you need.

Screen printing suits bold designs with a few colours at volume. Each colour needs its own screen, so there is a setup cost, and the price for each piece drops as the order grows.

Embroidery suits logos on hats, polos and jackets. The price follows the stitch count, with a one-time digitizing fee.

DTF suits full-colour designs on cotton, polyester and blends. DTG suits detailed artwork on cotton in small runs. Neither has a setup fee, so a single piece is fine.

A quick rule: a one-colour logo on 100 cotton shirts is screen printing. A photo on five shirts is DTG. A logo on caps is embroidery.

Our method picker asks three questions and names the one that fits: {site}/tools/method-picker`, `
I work at Zillions, a custom merch shop in Toronto, so take this as a printer's view.

Few colours and a lot of shirts: screen printing. Hats, polos, jackets: embroidery. Full colour on polyester or blends: DTF. Detailed art on cotton in small numbers: DTG.

The setup cost is what catches people. Screen printing and embroidery have one, DTF and DTG do not, so for a handful of shirts the last two usually cost less. Ask any shop to show the setup on its own line.`),
  ...both('zillions', 'print-file', 'What file do I need to print a logo on a shirt?', `
Most delays in a merch order start with the artwork file, and they are easy to avoid.

For screen printing and embroidery, send a vector file: AI, EPS, SVG or PDF. It can be made any size without getting blurry, and the colours can be separated cleanly.

For DTF and DTG, a PNG with a transparent background works well, at 300 DPI at the size it will be printed. A logo saved from a website is almost always too small.

Three checks before you send it: is the background really transparent, are the letters readable at the printed size, and is it the current version of the logo?

Then look at the proof. Every order at Zillions gets a digital proof with the artwork, its size and its place on the garment, and nothing is printed until you approve it: {site}/how-it-works`, `
I work at Zillions, a merch printer in Toronto. For screen printing or embroidery, a vector file (AI, EPS, SVG, PDF). For DTF or DTG, a PNG with a transparent background, 300 DPI at the printed size.

If all you have is a small logo from a website, ask your designer for the original first. A good shop tells you a file is too weak before it prints, not after. Always ask for a proof.`),
  ...both('zillions', 'one-shirt', 'Can I order just one custom shirt, and why does it cost more?', `
Yes, one is possible. It costs more for each piece than a hundred do, and the reason is setup.

Before the first shirt is printed, somebody checks the artwork, makes a proof and prepares the machine. On one shirt you pay for all of that. On a hundred it is shared.

Screen printing needs a screen for every colour, so it makes sense at volume. DTF and DTG print straight from the file with no setup fee, which makes them the usual choice for one piece or a small test run.

A good way to order: make one sample first, wear it, wash it, and then order the rest.

Zillions has no minimum. Enter any quantity on a product page and you see the price for that number: {site}/catalog`, `
I work at Zillions, a printer in Toronto. Yes, plenty of shops do a single shirt, us included. Ask for DTF or DTG, because they have no setup fee. Screen printing one shirt means paying for the screens.

If it is a test before a bigger order, wash it a few times before you order the rest.`),

  ...both('cleanguys', 'gutters-when', 'How often should gutters be cleaned in Toronto?', `
At least twice a year: late spring and late fall. A roof under tall trees may need a third visit.

Spring clears what winter left behind. Late fall matters more. Leaves that stay in the trough hold water, and that water freezes.

Signs you should not wait: water runs over the edge in the rain, plants grow in the trough, a section sags, the wall below is stained, or a downspout stays dry while it rains.

What a proper visit includes: the debris out of the trough, every downspout flushed, a look at the joints and brackets, and the ground below left clean. If a company clears the trough and does not flush the downspouts, the water still has nowhere to go.

CleanGuys looks after gutters for homes and businesses across the GTA. The quote is written and free: {site}/services/gutter-cleaning`, `
I work at CleanGuys, we do gutters across the GTA. Twice a year is right for most houses: late spring, and late fall once the leaves are down. Big trees over the roof, three times.

Next time it rains, look at the downspouts. If one stays dry, it is blocked, whatever the trough looks like. Whoever you hire, ask if flushing the downspouts is included.`),
  ...both('cleanguys', 'driveway-seal', 'How often should I seal an asphalt driveway in Ontario?', `
Every two to three years is common for asphalt. More often adds little, and new asphalt needs time to harden first.

Sealer protects against water getting in, freezing and widening the cracks. That is why the preparation matters more than the coat: cracks are filled first, and oil and weeds come off, or the coat will not hold.

Pick the season. Sealer cures best on a warm, dry surface. In Toronto that means May to September, when the average month is 12 degrees or warmer.

Keep cars and feet off until the crew says it has cured. A cure time of 24 to 48 hours is usual.

Before you ask for a price, measure the length and width and take a photo of the worst crack. It makes the quote faster and more exact: {site}/services/driveway-sealing`, `
I work at CleanGuys, an exterior property company in the GTA. Every two to three years, May to September, on a dry day. Skip it on brand new asphalt until it has hardened.

Ask what happens to the cracks before the sealer goes on. If the answer is "the sealer fills them", find someone else.`),
  ...both('cleanguys', 'hire-checks', 'What should I check before I hire an exterior cleaning company?', `
Someone on a ladder at your house is your concern too. Five checks take five minutes.

1. Insurance. Ask for proof of liability insurance, with a date on it.
2. WSIB papers for the crew.
3. A written quote that lists each service on its own line, so you can take one off.
4. What happens if you move the date or cancel. Get it in writing.
5. Photos before and after. They settle most disagreements.

Be careful with a price given at the door for a job nobody has measured. The size, the height and the condition of the property all move the price.

At CleanGuys, a crew company shows us its insurance and WSIB papers before it gets a job, and when a paper expires it gets no new jobs until it is renewed. How it works: {site}/about`, `
I work at CleanGuys (GTA), so I am biased, but these apply to anyone you hire: proof of liability insurance with a current date, WSIB papers, a written quote with each service on its own line, and the cancellation terms before you pay a deposit.

A real company sends those the same day. If someone gets annoyed that you asked, that is your answer.`),

  ...both('ajar', 'rent-or-buy', 'Should I rent or buy a tool I will use twice?', `
The honest answer is sometimes buy. Four questions usually settle it.

How many days will you really use it? Divide the price of a new one by the price of a day. If the answer is twelve and you use it twice a year, that is six years of renting before buying wins.

Where will it live? If you have a garage with room to spare, storage is free. In an apartment, it is the thing you step around in March.

Who looks after it? Engines want fresh fuel and blades want sharpening. When you rent, that is the owner's job.

Do you know which one you want? A weekend with a rented one is the cheapest way to find out that the heavy one is too heavy.

Ajar is a marketplace where people in Ontario rent out things they own. The four questions in full: {site}/blog/rent-or-buy-a-simple-test`, `
I work at Ajar, a marketplace for renting things from people nearby, so I have a side here. Divide the price of a new one by the price of a day. If you will not use it that many days in the next few years, rent it.

Buy it if you use it most weeks, or if a good used one costs about the same as two rentals.`),
  ...both('ajar', 'rent-out-gear', 'Can I make money renting out things I own?', `
You can, and it works best with things that cost a lot, that people need for a day or two, and that you already have: a pressure washer, a camera lens, a tent, folding tables.

What makes a listing work:

Photos that answer the question before it is asked: every side, the case, the accessories, any scratch.
A fair day price. If renting it ten times costs as much as buying it, nobody will.
A clear pickup area. The exact address is for a confirmed rental only.
Photos at the handover, both ways. They protect you and the renter.

Be honest with yourself about wear. Do not list something you could not bear to see scratched.

On Ajar, listing is free. You set the price and the rules and answer each request yourself. Ajar is the marketplace only and does not insure the items, so check your own policy: {site}/list-your-items`, `
I work at Ajar, a rental marketplace in Ontario. Yes, but think of it as an extra, not a salary. Things that are expensive, needed for a weekend and annoying to store do best: pressure washers, party tables, camping gear, camera lenses.

Take photos at every handover, both ways, and check what your home insurance says about things you rent out. Most people skip that second part.`),
  ...both('ajar', 'pickup-check', 'What should I check when I pick up a rented tool?', `
Five minutes at the pickup save an argument at the return.

Turn it on. Hear it run before you load it in the car.
Look at the cord, the hoses and the blade, and ask what is new and what is worn.
Take photos of every side, with the owner there. Take a photo of the fuel or battery level too.
Count the parts: bits, nozzles, the charger, the case.
Ask the one question people forget: what should I never do with it?

Then agree on the time and the state for the return: full tank or as it was, washed or not.

On Ajar, photos at the handover are part of the rental, so both sides have the same record. More for renters: {site}/blog/check-a-rented-tool-at-pickup`, `
I work at Ajar, a rental marketplace in Ontario. Turn it on before you leave, photograph every side with the owner there, and count the parts (chargers and nozzles are what goes missing).

Then ask what you should never do with it. Owners always have an answer, and it is usually how the last one broke.`),

  ...both('boook', 'boat-licence', 'Do I need a licence to rent a boat or a jet ski in Ontario?', `
You need proof of competency on board to drive any pleasure boat with a motor. That covers a small fishing boat, a pontoon and a jet ski.

A Pleasure Craft Operator Card is one kind of proof. You get it by passing a test, and it is good for life.

No card? You can still rent from a rental company. Before you leave, the company goes through the Rental Boat Safety Checklist with you, you both sign it, and it stays on board for that rental only. It cannot be used when a private person rents you their own boat.

Age matters too. A jet ski is for people of 16 or older, even with an adult beside them. A rental company may set a higher age, so ask before you book.

The rules, with the age and power limits in a table: {site}/guides/boat-and-jet-ski-licence-ontario`, `
I work at Boook, we list boats and stays. You need proof of competency for anything with a motor. The operator card is one kind. If you rent from a rental company, the signed rental checklist also counts, for that rental only.

It does not count if a private person rents you their boat: then you need the card or another accepted proof. And nobody under 16 may drive a jet ski. These are Transport Canada's rules, so check its site before a big trip.`),
  ...both('boook', 'toronto-str', 'Can I rent out my Toronto home for short stays?', `
In the City of Toronto, yes, if you live in it. A short stay is less than 28 days in a row, and the home has to be your principal residence. A second property does not qualify.

You register with the City first and put the registration number on every listing.

An entire home can be rented up to 180 nights in a calendar year. Up to three bedrooms in the home you live in have no night limit.

You collect the Municipal Accommodation Tax from the guest and report every quarter, even with no stays.

In a condo, read the building's bylaws first. They can stop short stays whatever the City allows.

Stays of 28 days or more are outside these rules. The fees and fines, with links to the City's pages: {site}/guides/toronto-short-term-rental-rules. This is a summary, not legal advice.`, `
I work at Boook, we look after small stays in the GTA. In Toronto it has to be the home you live in, and you register with the City before you list it. The whole home: up to 180 nights a year. Rooms in it: no night limit.

Condo owners, check your building's bylaws first. Not legal advice, the City's short-term rental page is the source.`),
  ...both('boook', 'deposit-hold', 'What is a damage deposit hold, and when do I get it back?', `
A hold is not a charge. The bank sets an amount aside on your card, and the money never leaves your account unless something is broken.

What to ask before you book any stay:

How much is the hold, and on which day is it placed?
When is the place inspected after you leave?
If something is damaged, do you get a list and a photo, or just a smaller amount back?

A released hold can still show on your statement for a few days. That is your bank's timing, so call the bank, not the host, if it stays.

Take a short video when you arrive and when you leave. It takes one minute.

On Boook, the hold is placed before the stay and released after the inspection. If anything is kept, you get an email that says what was found and how much: {site}/faq`, `
I work at Boook, we run small stays in the GTA. A hold sets money aside on your card but does not charge it. After check-out the host inspects and releases it, then your bank may take a few days to show that.

Use a credit card, because a hold on a debit card ties up real cash. And film the place for a minute when you arrive and when you leave.`),

  ...both('buyback', 'phone-prep', 'What should I do before I sell my old phone?', `
Do these in order, because some of them cannot be done after the phone is gone.

1. Back it up, and check that the backup opens.
2. Turn off Find My on an iPhone, or remove your Google account on an Android phone. A phone with an activation lock is close to worthless to a buyer.
3. Sign out of your accounts.
4. Erase the phone.
5. Take out the SIM card and any memory card.
6. Dial *#06#, write down the IMEI, and keep it with your receipt.

Be honest about the condition. A buyer inspects the phone, and a cracked back you did not mention changes the offer.

BuyBack Program buys phones, tablets and laptops across Canada, cracked ones too. You see a quote before you give your name: {site}`, `
I work at BuyBack Program, we buy used phones in Canada. The step people miss is turning off Find My (iPhone) or removing the Google account (Android) before they erase it. With the lock on, no honest buyer can take it.

Back up, remove the account, erase, take out the SIM. Write down the IMEI (dial *#06#) before you send it anywhere.`),
  ...both('buyback', 'cracked-phone', 'Is a cracked phone still worth anything?', `
Usually, yes. The parts inside still have value, and a screen can be replaced.

What lowers the price most is not the crack. It is a phone that does not turn on, a battery that is swollen, or an account that is still locked to the last owner.

Should you repair it first? Compare two numbers: what a buyer pays with the crack and what the same buyer pays without it. If the repair costs more than the difference, sell it as it is.

Do not post a phone with a swollen battery. Ask the buyer or your city's recycling depot what to do.

BuyBack Program makes an offer for cracked phones and for phones that do not fully work. Choose the real condition and see the price: {site}`, `
I work at BuyBack Program, we buy used phones in Canada, cracked ones too. Yes, it is worth something. Get a price with the crack and a price without it. If a new screen costs more than the difference, do not fix it.

What really kills the price is an iCloud or Google lock, so remove your account first.`),
  ...both('buyback', 'office-phones', 'How does a business sell old phones and laptops?', `
An office drawer full of old phones loses value every month. A sale in one lot is simple if you prepare it.

Make a list: model, storage, condition, and the IMEI or serial number.
Release every device from your device management first. A managed phone is as good as locked.
Remove the accounts of people who left. This takes the longest, so start there.
Ask who wipes the devices, when, and what you get in writing.
Ask for one statement that lists each device and what was paid for it. Your accountant will want it.

BuyBack Program makes one offer for the whole lot, inspects every device and sends one payment with a statement: {site}/business`, `
I work at BuyBack Program, we buy used devices from businesses in Canada. Before you ask anyone for a price, release the devices from your MDM and get the old staff accounts off them. That is what holds up almost every office lot.

Then send one list with model, storage, condition and serial number, and ask for a statement for each device, not just a total.`),

  ...both('adrunners', 'do-hangers-work', 'Do door hangers still work for a local business?', `
They can, for a business that serves the street it is on: a dentist, a roofer, a gym, a restaurant. They work badly for anything people buy once in ten years from the other side of the city.

Three things decide it. The area: pick streets where your customers already live. The offer: one, with an end date. And a way to count: a QR code or a code word that is on nothing else.

Then do it again. One run tells you little. The same area a few times tells you a lot.

Work out the cost for each new customer, not for each piece. If a run brings four customers and each stays for years, that is the number to compare with your other ads.

AdRunners prints door hangers and flyers and delivers them in the Greater Toronto Area. A shared run takes one business of each industry: {site}/how-it-works`, `
I work at AdRunners, we print and deliver door hangers in the GTA, so weigh this accordingly. They suit local services with repeat customers. They are a poor fit if you only need a few big clients.

Put one offer on it with an end date and a QR code that is nowhere else, so you can count. And run the same streets more than once before you judge it.`),
  ...both('adrunners', 'hanger-design', 'What should I put on a door hanger?', `
Someone reads it in the time it takes to walk from the door to the recycling bin. So:

One headline that says what you do and where. "Gutter cleaning in Leslieville" beats a slogan.
One offer, with an end date.
One picture of real work. Not a stock photo.
One way to answer: a phone number in large type, and a QR code that opens a page about this offer, not your home page.
Your name and your area, small, at the bottom.

Leave the rest off. The list of eleven services is what makes people stop reading.

Print the file at full size on paper and tape it to your own door before you approve it. Read it from two steps away.

At AdRunners you approve a proof before anything is printed: {site}/how-it-works`, `
I work at AdRunners, we print these. One headline with the service and the neighbourhood, one offer with an end date, one phone number in big type and a QR code to a page about that offer. That is all.

Print it at real size, tape it to your door and read it from two steps back. You will cut half the words.`),
  ...both('adrunners', 'delivery-proof', 'How do I know my flyers were really delivered?', `
It is the fair question to ask any distributor, because you are not there to see it.

Ask for these before you pay:
Photos from the route, taken on the day.
Map points that show where the person walked.
The number of doors, and how it was counted.
What happens at a door with a "no flyers" sign. The right answer is that it is skipped.

Then check it yourself. Put a QR code on the piece that is on nothing else, and watch the scans in the days after the run. Ask a friend who lives in the area.

At AdRunners your request page shows the photos and map points from your run, and counts the scans of your code: {site}/how-it-works`, `
I work at AdRunners, we deliver door hangers in the GTA. Ask for photos and map points from the route, not just "it is done". A company that has them sends them without a fuss.

And put a QR code on the piece that is used nowhere else. Scans in the days after the run are the best proof there is.`),

  ...both('tokenrocket', 'launch-plan', 'How long does it take to prepare a token launch?', `
Longer than most teams plan for, and the date is usually announced too early.

What has to stand before anyone hears a date: a site that explains the project in plain words, documents that match the site, a finished security review of the contract, a community with people who answer questions at all hours, and legal advice for the countries you speak to.

Work backwards. Write down the date, then put each piece of work before it with the weeks it really takes. If the first piece would have to start last month, move the date now. A date moved early costs nothing. A date moved in the last week costs trust.

We made a free planner that does this sum and warns you when the date is too close: {site}/tools/launch-timeline

TokenRocket does marketing for Web3 projects. We do not sell tokens and make no statement about prices or returns.`, `
I work at TokenRocket, a Web3 marketing agency. Do not announce the date first. List what must be finished (site, docs, security review, moderation, legal advice), put real weeks on each, and count back.

If the first item should have started last month, your date is wrong. Moving it before you announce it costs nothing.`),
  ...both('tokenrocket', 'community-mods', 'How do I keep scammers out of my project\'s community?', `
Every project with an active chat gets the same three attacks: a fake admin in the private messages, a fake support account, and a link to a copy of your site.

What helps:

Say it in the pinned message and in the welcome: we never message you first, and we never ask for your recovery phrase.
Give admins a mark that others cannot copy, and keep one public list of them on your site.
Restrict links from new members.
Have somebody awake in each time zone your members live in. Most attacks come at night.
Keep one page with every official link, and point to it each time.

When it happens anyway, say so in public within the hour. Silence looks worse than the scam.

More on running a launch community: {site}/playbooks`, `
I work at TokenRocket, we run communities for Web3 projects. Pin one line: we never message you first and never ask for your recovery phrase. Then keep one page with all official links and answer every "is this real?" with it.

Restrict links from new accounts, and have a moderator awake at night. That is when the fake admins come out.`),
  ...both('tokenrocket', 'unlock-schedule', 'What is a token unlock schedule, and why do people ask for it?', `
It says who holds how much of the supply and in which month they are able to move it: the team, early backers, the community, the treasury.

Readers look for three things. The first month: how much can move on day one? The steps: is there a month when a large group unlocks at once? And the team: does it wait as long as everybody else?

Publish it as a table and a chart, with dates and not only "after 12 months". Keep the same numbers in every document. A schedule that says one thing on the site and another in the deck does more damage than a hard one.

Our free planner turns your numbers into the month by month chart, a table and a file: {site}/tools/unlock-schedule

It is a way to show a plan clearly. It says nothing about price, and it is not investment advice.`, `
I work at TokenRocket, a Web3 marketing agency. It is the table of who can move how many tokens and when. People look at how much is free on day one, whether one month has a big jump, and whether the team waits like everyone else.

If a project will not publish one with real dates, that tells you something. Not investment advice.`)
];
