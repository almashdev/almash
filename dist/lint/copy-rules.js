// Copy rules shared by the page lint (copylint.mjs), the text check (bin/check-text.sh) and unit tests. Pure.
// The rules every Almash business follows: plain words, no long dashes (em or en) in copy, docs or SQL, the brand
// spelled one way. A business adds its own brand and banned-word rules with `extraRules`.
/** No em dash and no en dash (also as HTML entities). */
export const DASH_RULES = [
    { re: /\u2014|&mdash;/, what: 'em dash' },
    { re: /\u2013|&ndash;/, what: 'en dash' }
];
/** The text a person reads on a rendered page: scripts (except JSON-LD), styles and attribute values removed. */
export function visibleText(html, ignoreAddresses = []) {
    let t = html
        .replace(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g, ' ')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, ' ')
        .replace(/\b(href|src|srcset|content|action)="[^"]*"/gi, ' ')
        .replace(/https?:\/\/[^\s"<]+/g, ' ');
    for (const re of ignoreAddresses)
        t = t.replace(re, ' ');
    return t;
}
/** Every rule that matches the text, with a short excerpt. */
export function lintCopy(text, rules = DASH_RULES) {
    const out = [];
    for (const { re, what } of rules) {
        const m = re.exec(text);
        if (m)
            out.push({ rule: what, index: m.index, excerpt: text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ') });
    }
    return out;
}
/** Lines of source text (docs, SQL, copy files) with a long dash used as a sentence dash. */
export function dashLines(source) {
    const lines = [];
    source.split('\n').forEach((l, i) => { if (/\u2014| \u2013 /.test(l))
        lines.push(i + 1); });
    return lines;
}
