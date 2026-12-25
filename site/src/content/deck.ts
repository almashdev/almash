import type { Deck } from '@kit/learn/index.ts';

// The investor deck's slides (kit learn): see docs/kit/guides-academy-deck.md in the platform repo. Every figure names
// its source; never a number, review or price that cannot be traced. Values with no source in the repository are
// written as "to confirm".
export const deck: Deck = {
  business: 'Almash',
  title: 'Almash: investor deck',
  asOf: '2026-12-25',
  slides: [
    { kind: 'title', title: 'Almash', subtitle: 'One company that builds and runs several small businesses on one shared platform.',
      note: 'Almash is the parent company (almash.ca) and the hub every business runs on (hub.almash.ca).' },
    { kind: 'points', title: 'The problem', points: [
      'A small business needs the same things as a large one: a site, bookings or orders, payments, email, a phone line, staff sign-in and security.',
      'Building those again for each new business costs months and repeats every mistake.',
      'Running several businesses from separate tools means separate logins, separate phone numbers and customers lost between them.'
    ] },
    { kind: 'points', title: 'Our answer', points: [
      'One shared kit: sign-in, payments, email, the phone line, search pages, security and the staff academy, built once and used by every business.',
      'One hub: staff sign in once and see every business they work in, side by side.',
      'Each business keeps its own database and its own brand; the hub reads it only through a fixed internal API.'
    ] },
    { kind: 'points', title: 'The product', points: [
      'almash.ca: the company site, enquiries and the central careers page for every business.',
      'The hub: one inbox for approvals, to-dos, leads, orders, earnings, customers, alerts and hiring across every business.',
      'One live map of the visitors on every connected business\'s site, with no names on it.',
      'The shared phone line: one number, calls and texts in the browser, one thread per caller, STOP across every business.',
      'One weekly staff meeting for every business, with slides built from the week\'s records.',
      'Guides, a staff academy with quizzes and this investor deck, in every business, from the same kit.'
    ] },
    { kind: 'points', title: 'The businesses', points: [
      'Zillions: custom merchandise, designed and ordered online.',
      'CleanGuys: exterior cleaning and property care.',
      'Boook: property rentals and stays.',
      'Ajar: a marketplace to rent anything from other people.',
      'BuyBack Program: buys used phones, tablets and laptops.',
      'AdRunners: flyer and door hanger advertising for local businesses.',
      'TokenRocket: launch and growth services for web3 projects.'
    ] },
    { kind: 'figures', title: 'On the platform', figures: [
      { label: 'Businesses set up on the server plan, besides almash.ca', value: '7', source: 'infra/businesses.conf (zillions, cleanguys, adrunners, tokenrocket, ajar, boook, buyback)' },
      { label: 'Of those, with a live site on our server', value: '4', source: 'infra/server/live, 2026-12-25 (zillions, ajar, cleanguys, boook)' },
      { label: 'Release plan for almash.ca and the hub', value: '7 releases (R1 to R6, with R2b for the apps)', source: 'docs/handoff/almash/BUILD_PLAN.md, Releases at a glance' }
    ], note: 'Each business is a separate brand with its own customers; their numbers are reported by each business, not here.' },
    { kind: 'points', title: 'How it makes money', points: [
      'Each business earns from its own customers: orders, bookings, services or fees, as its own plan sets out.',
      'Almash owns and runs the businesses, so a shared platform lowers the cost of every one of them and of each new one.',
      'Group revenue and margins: to confirm (no audited figures in the repository).'
    ] },
    { kind: 'text', title: 'The market', body: 'Each business addresses its own market (custom merchandise, exterior cleaning, local advertising, stays, rentals between people, used devices and web3 services). The common thread is small service and commerce businesses that win on fast response and good operations, which the shared platform gives each of them from day one. Market sizes: to confirm per business.' },
    { kind: 'points', title: 'Built so far', points: [
      'almash.ca on the shared platform: enquiries, live chat, careers and the staff portal.',
      'The hub: every business side by side in one inbox, one earnings page, one list of leads and one live map.',
      'Calls and texts on the shared line, answered from the hub.',
      'Hiring from the first application to the staff account, with referrals to Sales and reminders for new staff.',
      'Role agents that draft replies and take notes. People send. Each agent stays off until it passes the training and an Admin switches it on.',
      'A growth desk for every business: listings, links and a promo calendar.',
      'Guides, a staff academy and an investor deck in every business.',
      'Customer and revenue traction: to confirm, reported by each business.'
    ], note: 'Sources: docs/releases (r1 to r4a) and docs/changes.' },
    { kind: 'points', title: 'Built, and switched on business by business', points: [
      'One Almash login for customers. It proves an email address; each business keeps its own accounts.',
      'Free and paid plans for partners who have their own site on one of our businesses, with prices and limits each business sets.',
      'Personal pages for sales staff.'
    ], note: 'Sources: docs/kit/customer-login.md and docs/kit/plans.md. The login starts off for every business and is switched on in the hub for Ajar first; plans and pages arrive with each business\'s own release.' },
    { kind: 'points', title: 'Team and operations', points: [
      'An owner-operator runs the group, with remote staff in executive assistance, customer service, operations and sales.',
      'Staff are hired centrally through almash.ca/careers. They sign the agreement, then finish the academy.',
      'Every change ships as a numbered release with full checks; the code and the database live in the repository.',
      'Security first: two-step sign-in for all staff, row-level security on every table, an audit log of every sensitive change.'
    ] },
    { kind: 'points', title: 'What comes next', points: [
      'Bring the three remaining businesses live: AdRunners, BuyBack Program and TokenRocket.',
      'iOS and Android apps in the stores. The apps of the businesses are built; the store releases are still to come.',
      'Switch on the customer login, the plans and the agents, one business at a time.',
      'Staff time and pay in the hub.',
      'Investor pages, documents and company finance in the hub.',
      'Group marketing.'
    ], note: 'Source: docs/handoff/almash/BUILD_PLAN.md, Releases at a glance, less what the release notes show as built. The apps: REQ-073 and REQ-021 in docs/owner/requirements.md.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm with the owner. Funds would go to launching the businesses already built on the platform and to the next ones, each starting with the shared kit instead of from nothing.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
