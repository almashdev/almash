export const businesses = [
  {
    slug: "cleanguys",
    name: "CleanGuys",
    description: "Exterior property services for residential and commercial clients.",
    shortDescription: "Exterior property services: window cleaning, gutters, pressure washing, driveways, landscaping, snow removal.",
    url: "https://cleanguys.ca",
    icon: "sparkles",
  },
  {
    slug: "zillions",
    name: "Zillions",
    description: "Custom merchandise production, fulfillment, and branded merch systems.",
    shortDescription: "Custom merch: screen printing, embroidery, print-on-demand, and à la carte orders.",
    url: "https://zillions.ca",
    icon: "shirt",
    noEmbed: true,
  },
  {
    slug: "almash-auto",
    name: "Almash Auto",
    description: "Private Mercedes rental fleet.",
    shortDescription: "Private Mercedes rental fleet.",
    url: "https://almashauto.ca",
    icon: "car",
  },
  {
    slug: "ejar",
    name: "EJAR",
    description: "Peer-to-peer marketplace for renting out almost anything.",
    shortDescription: "Peer-to-peer marketplace to rent out almost anything.",
    url: "https://ejar.ca",
    icon: "repeat",
  },
  {
    slug: "tokenrocket",
    name: "TokenRocket",
    description: "Web3 marketing for token launches, crypto projects, and community growth.",
    shortDescription: "Web3 marketing for token launches, crypto projects, and community growth.",
    url: "https://tokenrocket.ca",
    icon: "rocket",
  },
  {
    slug: "adrunners",
    name: "AdRunners",
    description: "Door hanger printing and distribution for local customer acquisition.",
    shortDescription: "Door hanger printing and distribution for local business customer acquisition.",
    url: "https://adrunners.ca",
    icon: "megaphone",
  },
  {
    slug: "buybackprogram",
    name: "BuyBackProgram",
    description: "Buy and sell used phones.",
    shortDescription: "Buy and sell used phones.",
    url: "https://buybackprogram.ca",
    icon: "smartphone",
  },
  {
    slug: "piggybank",
    name: "PiggyBank",
    description: "Spend crypto in the real world through card-based financial tools.",
    shortDescription: "Spend crypto in the real world through card-based financial products.",
    url: "https://piggybank.cards",
    icon: "piggyBank",
  },
] as const;

export const timeline = [
  {
    year: 2016,
    business: "OntarioBoard",
    origin:
      "Started with hoverboard savings from a minimum wage job. Used guerilla marketing at events: test rides that converted into discounted purchases on the spot.",
  },
  {
    year: 2017,
    business: "Zillions",
    origin:
      "Launched as a clothing brand, driving sales through micro-influencer referral codes. Later evolved into a full custom merch operation.",
  },
  {
    year: 2017,
    business: "LionBubbleSoccer",
    origin:
      "A bubble soccer rental and event company, born alongside OntarioBoard, sharing event staff and space at fairs and trade shows to promote private bookings.",
  },
  {
    year: 2018,
    business: "CleanGuys",
    origin:
      "A repeat OntarioBoard customer ran a window cleaning operation. He mentored and trained us, and CleanGuys was born from that relationship.",
  },
  {
    year: 2018,
    business: "OntarioBoard → Big Box",
    origin:
      "OntarioBoard scaled into wholesale, securing distribution through big box retail stores.",
  },
  {
    year: 2019,
    business: "Zillions → Custom Merch",
    origin:
      "Zillions kept getting asked who the supplier was. The pivot: stop being the client, become the supplier. Full custom merch services launched.",
  },
  {
    year: 2020,
    business: "AdRunners",
    origin:
      "Door hangers were CleanGuys' highest-performing marketing tactic. The idea: sell ad space on the back of those same flyers. AdRunners was born from that.",
  },
  {
    year: 2020,
    business: "BuyBackProgram",
    origin:
      "Small businesses upgrading their phone lines were sitting on bulk used devices with nowhere to sell. We bought them below market and moved them locally.",
  },
  {
    year: 2021,
    business: "TokenRocket",
    origin:
      "Web3 and crypto marketing demand was growing fast. TokenRocket launched to serve token projects, crypto launches, and community growth.",
  },
  {
    year: 2022,
    business: "Almash Auto",
    origin:
      "Built from genuine interest in premium vehicles, starting a private Mercedes rental fleet listed on Turo, RideAlike, and privately.",
  },
  {
    year: 2025,
    business: "EJAR",
    origin:
      "Rentals had no real home, just buy-and-sell marketplaces. EJAR is a peer-to-peer platform built specifically for listing and renting almost anything.",
  },
  {
    year: 2026,
    business: "PiggyBank",
    origin:
      "Crypto marketing clients kept hitting the same wall: no clean way to spend what they earned. PiggyBank bridges crypto holdings to real-world spending through card products.",
  },
] as const;

export type Business = (typeof businesses)[number];
export type TimelineEntry = (typeof timeline)[number];
