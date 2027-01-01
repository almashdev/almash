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

/** What an amount field holds after a key: a phone set to a region that writes 12,50 has a comma on its number keys and no point, and a
 *  comma is taken out of an amount later, so 12,50 became 1,250. Only a comma that was just typed turns; a pasted "1,250" stays. */
export function pointTyped(next: string, before = ''): string {
  const commas = (t: string) => t.split(',').length;
  const one = next.length === before.length + 1 && commas(next) === commas(before) + 1;
  return one && !before.includes('.') ? next.replace(',', '.') : next.replace('\u066b', '.');
}

/** An amount as a person wrote it, ready for Number(): "$1,250.00" is 1250.00 and "12,50" is 12.50. In place of replace(/[$,\s]/g, ''). */
export function amountText(typed: string): string {
  const t = typed.replace(/[$\s]/g, '');
  return /^-?\d+,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
}
