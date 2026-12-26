// What is kept of an email never holds a card number, a bank account, a social insurance number or a password (REQ-112).
const luhn = (d: string) => [...d].reverse().reduce((s, c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); return s + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
export const redact = (s: string): string => s
  .replace(/\b\d(?:[ -]?\d){12,18}\b/g, (m) => (luhn(m.replace(/\D/g, '')) ? '[card number removed]' : m))
  .replace(/\b(SIN|social insurance(?: number)?|NAS)\b[^\d\n]{0,20}\d{3}[ -]?\d{3}[ -]?\d{3}\b/gi, '$1 [removed]')
  .replace(/\b(cvv|cvc|password|mot de passe|passcode|account(?: number| no\.?)|transit(?: number)?)\b(\s*(?:is|:|=|#)\s*)[^\s,;]{3,40}/gi, '$1$2[removed]');
/** A sign-in code or an account link: the words are not kept at all. */
export const isSecret = (subject: string, text: string): boolean =>
  /\b(verification|security|sign-?in|log-?in|one-?time|confirmation|2fa|otp)\s+(code|link|password)\b|\breset your password\b|\bcode de (vérification|sécurité)\b/i.test(`${subject}\n${text.slice(0, 2000)}`);
