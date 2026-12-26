export function linkParts(words) {
    const out = [];
    let at = 0;
    for (const m of words.matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
        let url = m[0].replace(/[.,;:!?'’”]+$/, '');
        // a bracket belongs to the sentence unless it was opened inside the address
        while (/[)\]]$/.test(url) && url.split('(').length + url.split('[').length < url.split(')').length + url.split(']').length)
            url = url.slice(0, -1).replace(/[.,;:!?]+$/, '');
        if (!URL.canParse(url))
            continue;
        if (m.index > at)
            out.push({ text: words.slice(at, m.index) });
        out.push({ text: url, href: url });
        at = m.index + url.length;
    }
    if (at < words.length || !out.length)
        out.push({ text: words.slice(at) });
    return out;
}
