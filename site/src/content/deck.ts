import type { Deck } from '@kit/learn/index.ts';

// The investor deck's slides (kit learn): see docs/kit/guides-academy-deck.md in the platform repo. Every figure names
// its source; never a number, review or price that cannot be traced. Values with no source in the repository are
// written as "to confirm".
export const deck: Deck = {
  business: 'Almash',
  title: 'Almash: investor deck',
  asOf: '2026-11-14',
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
      'The hub: Today, to-dos, leads and orders across businesses, people linked across businesses, alerts and hiring.',
      'The shared phone line: one number for every business, calls in the browser, one thread per caller, STOP across every business.',
      'Guides, a staff academy with quizzes and this investor deck, in every business, from the same kit.'
    ] },
    { kind: 'figures', title: 'The businesses on the platform', figures: [
      { label: 'Businesses set up on the server plan, besides almash.ca', value: '7', source: 'infra/businesses.conf (zillions, cleanguys, adrunners, tokenrocket, ajar, boook, buyback)' },
      { label: 'Release plan for almash.ca and the hub', value: '7 releases (R1 to R6, with R2b for the apps)', source: 'docs/handoff/almash/BUILD_PLAN.md, Releases at a glance' }
    ], note: 'Each business is a separate brand with its own customers; their numbers are reported by each business, not here.' },
    { kind: 'points', title: 'How it makes money', points: [
      'Each business earns from its own customers: orders, bookings, services or fees, as its own plan sets out.',
      'Almash owns and runs the businesses, so a shared platform lowers the cost of every one of them and of each new one.',
      'Group revenue and margins: to confirm (no audited figures in the repository).'
    ] },
    { kind: 'text', title: 'The market', body: 'Each business addresses its own market (custom merchandise, cleaning, advertising, short stays, rentals and more). The common thread is small service and commerce businesses that win on fast response and good operations, which the shared platform gives each of them from day one. Market sizes: to confirm per business.' },
    { kind: 'points', title: 'Traction so far', points: [
      'almash.ca rebuilt on the shared platform: enquiries, careers and the staff portal (release R1).',
      'The hub portal across businesses and calls in the browser on the shared line (release R2, part 1).',
      'Guides, the staff academy and the investor deck in every business (kit 0.1.5).',
      'Customer and revenue traction: to confirm, reported by each business.'
    ], note: 'Sources: docs/releases/r1.md, docs/releases/r2.md and the kit release notes.' },
    { kind: 'points', title: 'Team and operations', points: [
      'An owner-operator runs the group, with remote staff in executive assistance, customer service, operations and sales.',
      'Staff are hired centrally through almash.ca/careers and trained in each business\'s academy.',
      'Every change ships as a numbered release with full checks; the code and the database live in the repository.',
      'Security first: two-step sign-in for all staff, row-level security on every table, an audit log of every sensitive change.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'R2: finish the hub portal (alerts, digests, health).',
      'R2b: iOS and Android apps for the hub and each business.',
      'R3: people: hiring, the academy, time and pay in the hub.',
      'R4: investors, documents, identity and finance.',
      'R5: AI, the connector and group marketing. R6: hardening and a security audit.'
    ], note: 'Source: docs/handoff/almash/BUILD_PLAN.md, Releases at a glance.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm with the owner. Funds would go to launching the businesses already built on the platform and to the next ones, each starting with the shared kit instead of from nothing.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
