// Local businesses across Canada (REQ-105, second part). Server jobs only: overture (needs hyparquet), site-read and guarded-fetch.
// Web pages: feed and the types.
export { cleanItem, readFeed, FEED_PAGE, HOME_ORIGIN, type SupplyHome, type SupplyItem } from './feed.ts';
export type { LocalBusiness, SupplyKind } from './kinds.ts';
export { factLines, HOME_WORDS } from './fact-words.ts';
export type { Facts, Home } from './site-facts.ts';
