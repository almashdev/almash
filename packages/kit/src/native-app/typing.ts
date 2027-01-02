// What an iPhone or Android keyboard shows for a field, from the field's own label: digits for a phone number, "@" for an email
// address, capitals for a postal code, and the phone's own suggestion of the person's details. A field that says it itself wins.

export type Typing = {
  keyboardType?: 'phone-pad' | 'email-address'; autoCapitalize?: 'none' | 'words' | 'characters'; autoCorrect?: false;
  autoComplete?: 'tel' | 'email' | 'name' | 'postal-code'; textContentType?: 'telephoneNumber' | 'emailAddress' | 'name' | 'postalCode';
};

const PHONE: Typing = { keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber' };
const EMAIL: Typing = { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress' };
const NAME: Typing = { autoCapitalize: 'words', autoCorrect: false, autoComplete: 'name', textContentType: 'name' };
const POSTAL: Typing = { autoCapitalize: 'characters', autoCorrect: false, autoComplete: 'postal-code', textContentType: 'postalCode' };

/** Only a label that asks for one thing counts: "Name, email or phone" is a search, and "Phone model" is not a number. Only the
 *  person's own name ("Your name") is suggested, never where staff type somebody else's. */
export function typingFor(label: string): Typing {
  const all = label.replace(/\([^)]*\)|\*/g, ' ').trim().toLowerCase();
  if (/\bor\b/.test(all)) return {};
  const ask = all.split(/[,?:]\s/).map((x) => x.trim()).filter((x) => x && !/^(for|so) /.test(x)), one = ask.at(-1) ?? '';
  if (ask.length > 2) return {};
  if (/^((your|their|my) )?(mobile|cell|phone|telephone)( phone)?( number)?$/.test(one)) return PHONE;
  if (/^((your|their|my|work|guest|second|contact|e-transfer|admin) ){0,2}e-?mail( address)?$/.test(one)) return EMAIL;
  if (/^your (full |legal |full legal )?name$/.test(one)) return NAME;
  if (/^((your|business) )?postal code$/.test(one)) return POSTAL;
  return {};
}

/** Spread after a field's own props. A form that passes "default" (or an empty keyboard) for every plain field has not chosen one: a
 *  phone number or an email address still gets its own keys. A keyboard the field does name, a long box and a password keep theirs. */
export function labelKeys(p: { label: string; keyboardType?: string; multiline?: boolean; secureTextEntry?: boolean }): Omit<Typing, 'autoComplete' | 'textContentType'> {
  if (p.multiline || p.secureTextEntry || (p.keyboardType && p.keyboardType !== 'default')) return {};
  const t = typingFor(p.label);
  return t.keyboardType === 'email-address' ? { keyboardType: t.keyboardType, autoCapitalize: 'none', autoCorrect: false } : t.keyboardType ? { keyboardType: t.keyboardType } : {};
}

/** An amount as a person wrote it, ready for Number(): "$1,250.00" and "1,250" are 1250, "12,50" is 12.50, "0,005" is 0.005. A comma with
 *  three digits after it parts the thousands; any other single comma is the point of a keyboard that writes 12,50. In place of
 *  replace(/[$,\s]/g, ''), on the phone and on the server. */
export function amountText(typed: string): string {
  const t = typed.replace(/[$\s]/g, '').replace('\u066b', '.'), comma = t.lastIndexOf(','), point = t.lastIndexOf('.');
  if (comma < 0) return t;
  if (point > comma) return t.replace(/,/g, '');
  if (point >= 0) return t.replace(/\./g, '').replace(',', '.');
  return /^-?[1-9]\d{0,2}(,\d{3})+$/.test(t) || t.indexOf(',') !== comma ? t.replace(/,/g, '') : t.replace(',', '.');
}

/** What an amount field shows: the keys as they were pressed, while the page holds the number they make. At the comma itself nobody can
 *  know if 1,250 or 1,25 comes, so the typed text is never changed. A value the page sets itself (cleared, filled in) wins. */
export const amountShown = (keys: string, value: string): string => (amountText(keys) === value ? keys : value);
