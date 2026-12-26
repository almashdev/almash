// Apple Hide My Email (kit 0.40.0, REQ-103; from CarmaCars REQ-1142). An address at privaterelay.appleid.com forwards only
// mail from senders Apple has registered, so a business's mail may not arrive. Customer forms keep the address and warn.
export const isAppleRelay = (email: string) => /@privaterelay\.appleid\.com$/i.test(email.trim());

/** The notice under an email field while it holds a relay address. A notice, not a block. */
export const APPLE_RELAY_NOTE = 'This is an Apple Hide My Email address. Our emails may not reach it. If you do not get ours, use your real address (it can still be your iCloud one, name@icloud.com).';

/** The refusal for a form that must reach the person (a staff or partner sign-up). */
export const APPLE_RELAY_WORDS = 'Apple\'s Hide My Email address cannot receive our emails. Use your real email address (it can still be your iCloud one, name@icloud.com).';
