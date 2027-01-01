// The App Review demo dataset, brand side (see sql/demo-data.sql.tmpl). A demo person always has an address on the reserved
// demo domain and a phone in the 555 01xx range, so a sender can refuse them and a report can leave them out.
export const DEMO_EMAIL_DOMAIN = 'demo.example.test';
export const isDemoEmail = (email: string): boolean => email.trim().toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
/** A number whose last seven digits are 555 01xx (the reserved fictional range), with any punctuation or area code. */
export const isDemoPhone = (phone: string): boolean => /^55501\d\d$/.test(phone.replace(/\D/g, '').slice(-7));
export const demoEmail = (local: string): string => `${local.toLowerCase().replace(/[^a-z0-9._-]/g, '')}@${DEMO_EMAIL_DOMAIN}`;
/** True when a message must not be sent: the outbox and text senders call this before sending. */
export const refuseDemoRecipient = (to: { email?: string | null; phone?: string | null }): boolean => (!!to.email && isDemoEmail(to.email)) || (!!to.phone && isDemoPhone(to.phone));
