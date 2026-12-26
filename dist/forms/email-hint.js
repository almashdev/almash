// What is wrong with a typed email, for the hint under the field. Pure.
/** Reel DhUZ49IRRj7 (inline validation): what is wrong with a typed email, or null. The browser accepts "a@gmailcom". */
export function emailHint(value) {
    const s = value.trim();
    if (!s)
        return null;
    if (!s.includes('@'))
        return 'Missing the @';
    const [name, domain, ...rest] = s.split('@');
    if (rest.length || /\s/.test(s))
        return 'Check the email address';
    if (!name)
        return 'Missing the name before the @';
    if (!domain)
        return 'Missing the part after the @';
    if (!domain.includes('.'))
        return 'Missing a dot after the @';
    if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..'))
        return 'Check the part after the @';
    return null;
}
