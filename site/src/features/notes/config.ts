// REQ-085: the quiet blog at /notes (kit blog module). The parent company's part: who writes, what about, which facts, which businesses a
// post may link. Facts come from the public story on this site (src/features/home/timeline.ts) and the brand list. Never CarmaCars
// (its own business with a partner) and never PiggyBank. The supply sides of BuyBack and Zillions stay out (REQ-082).
import type { BlogConfig } from '@kit/blog/index.ts';

export const NOTES_PATH = '/notes';

export const NOTES: BlogConfig = {
  brandSlug: 'almash', brandName: 'Almash', origin: 'https://almash.ca', basePath: NOTES_PATH, cadenceDays: 3, maxLinks: 2,
  bannedTerms: ['piggybank', 'carmacars', 'subcontractor', 'free leads', 'wholesale supplier'],
  personas: [
    { id: 'desk', byline: 'Almash, from the office', voice: 'Plain and a little dry, like the person who keeps the company history straight and tells the same story the same way twice. Short paragraphs, concrete details, no hype.' },
    { id: 'team', byline: 'The Almash team', voice: 'Practical and candid about what worked and what did not. Talks about real customers and real questions that kept coming in, never about strategy for its own sake.' }
  ],
  targets: [
    { key: 'cleanguys', name: 'CleanGuys', url: 'https://cleanguys.ca/', topics: ['cleaning'], anchors: ['a window and gutter cleaning crew', 'exterior property cleaning for homes and commercial buildings', 'cleanguys.ca'] },
    { key: 'adrunners', name: 'AdRunners', url: 'https://adrunners.ca/', topics: ['door-hangers', 'marketing'], anchors: ['door hanger printing and distribution', 'door to door flyer distribution', 'adrunners.ca'] },
    { key: 'zillions', name: 'Zillions', url: 'https://zillions.ca/', topics: ['merch'], anchors: ['custom merch with screen printing and embroidery', 'a custom merch supplier', 'zillions.ca'] },
    { key: 'buyback', name: 'BuyBack Program', url: 'https://buybackprogram.ca/', topics: ['electronics'], anchors: ['a program that buys used phones', 'selling a batch of used phones', 'buybackprogram.ca'] },
    { key: 'ajar', name: 'Ajar', url: 'https://ajar.rent/', topics: ['rentals'], anchors: ['a marketplace for renting things to people nearby', 'listing an item for rent', 'ajar.rent'] },
    { key: 'tokenrocket', name: 'TokenRocket', url: 'https://tokenrocket.ca/', topics: ['web3'], anchors: ['marketing for token launches and community growth', 'a Web3 marketing team', 'tokenrocket.ca'] }
  ],
  topics: [
    { id: 'hoverboard-start', title: 'The hoverboard that started the company', brief: 'How the first business began in 2016 and what the test rides taught us.', tags: ['origin', 'events'],
      facts: ['The first business, OntarioBoard, launched in 2016 with savings from a minimum wage job.', 'We bought a few hoverboards and sold them at events.', 'The tactic was a test ride. The price of the purchase was discounted by what had already been spent, and the sale closed on the spot.', 'It worked.', 'Almash did not start with a plan.', 'Later OntarioBoard went wholesale and secured distribution through big box retail stores.'] },
    { id: 'door-hangers-origin', title: 'Why a cleaning crew ended up selling door hangers', brief: 'Door hangers were the best tactic at CleanGuys, so we sold the same reach to others.', tags: ['marketing', 'door-hangers', 'cleaning'],
      facts: ['CleanGuys began in 2018.', 'Door hangers were the best performing marketing tactic at CleanGuys.', 'AdRunners began in 2020.', 'The idea was to sell ad space on the back of those same flyers.', 'AdRunners prints door hangers and distributes them door to door for local businesses.', 'Local customer acquisition is the aim.'] },
    { id: 'cleaning-mentor', title: 'A repeat customer who taught us to clean windows', brief: 'How CleanGuys began from a customer relationship in 2018.', tags: ['cleaning', 'origin'],
      facts: ['A repeat OntarioBoard customer ran a window cleaning operation.', 'He mentored and trained the team.', 'CleanGuys was born from that relationship in 2018.', 'CleanGuys looks after the outside of homes and commercial buildings.', 'Services include window cleaning, gutter cleaning, pressure washing, driveways, landscaping and snow removal.'] },
    { id: 'supplier-pivot', title: 'From clothing brand to the supplier people asked about', brief: 'Why Zillions stopped being the client and became the supplier.', tags: ['merch', 'origin'],
      facts: ['Zillions launched in 2017 as a clothing brand.', 'Sales were driven by micro-influencer referral codes.', 'Customers kept asking who the supplier was.', 'In 2019 the pivot came: stop being the client and become the supplier.', 'Zillions now offers custom merch: screen printing, embroidery, print on demand and a la carte orders.'] },
    { id: 'used-phones', title: 'What small businesses do with last year\'s phones', brief: 'The gap that led to a program for used devices.', tags: ['electronics', 'origin'],
      facts: ['Small businesses upgrading their phone lines were sitting on used devices.', 'They had nowhere to sell them in bulk.', 'We bought the devices below market and moved them locally.', 'This began in 2020 as BuyBack Program.', 'BuyBack Program buys and sells used phones.'] },
    { id: 'rentals-home', title: 'Renting things has no real home online', brief: 'The gap that led to Ajar, a peer-to-peer rental marketplace.', tags: ['rentals', 'origin'],
      facts: ['Online, rentals had no real home, only buy-and-sell marketplaces.', 'Ajar is a peer-to-peer platform for listing and renting almost anything.', 'It is live today and in beta testing.', 'Ajar began in 2026.'] },
    { id: 'web3-marketing', title: 'Why we built a marketing team for crypto projects', brief: 'Demand for Web3 marketing and what TokenRocket does.', tags: ['web3', 'origin'],
      facts: ['Web3 and crypto marketing demand was growing fast.', 'TokenRocket launched in 2021.', 'It serves token projects, crypto launches and community growth.', 'Its services are token launch marketing and community growth.'] },
    { id: 'how-we-pick', title: 'How we decide a business is worth starting', brief: 'The operating idea behind every business: real demand, a real system, built to last.', tags: ['origin'],
      facts: ['Almash did not start with a plan.', 'Each business was started because a real opportunity showed up: a gap in the market, a skill that transferred, a question that kept coming from customers.', 'Businesses were started, refined, and sometimes wound down.', 'The ones that worked got better systems.', 'Every Almash business starts with a real problem and a practical answer.', 'Build the system, make it repeatable, and let the brand compound over time.', 'Each business runs on its own, under the same operating philosophy.'] }
  ]
};
