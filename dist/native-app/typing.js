// What an iPhone or Android keyboard shows for a field, from the field's own label: digits for a phone number, "@" for an email
// address, capitals for a postal code, and the phone's own suggestion of the person's details. A field that says it itself wins.
const PHONE = { keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber' };
const EMAIL = { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress' };
const NAME = { autoCapitalize: 'words', autoCorrect: false, autoComplete: 'name', textContentType: 'name' };
const POSTAL = { autoCapitalize: 'characters', autoCorrect: false, autoComplete: 'postal-code', textContentType: 'postalCode' };
/** Only a label that asks for one thing counts: "Name, email or phone" is a search, and "Phone model" is not a number. Only the
 *  person's own name ("Your name") is suggested, never where staff type somebody else's. */
export function typingFor(label) {
    const all = label.replace(/\([^)]*\)|\*/g, ' ').trim().toLowerCase();
    if (/\bor\b/.test(all))
        return {};
    const ask = all.split(/[,?:]\s/).map((x) => x.trim()).filter((x) => x && !/^(for|so) /.test(x)), one = ask.at(-1) ?? '';
    if (ask.length > 2)
        return {};
    if (/^((your|their|my) )?(mobile|cell|phone|telephone)( phone)?( number)?$/.test(one))
        return PHONE;
    if (/^((your|their|my|work|guest|second|contact|e-transfer|admin) ){0,2}e-?mail( address)?$/.test(one))
        return EMAIL;
    if (/^your (full |legal |full legal )?name$/.test(one))
        return NAME;
    if (/^((your|business) )?postal code$/.test(one))
        return POSTAL;
    return {};
}
