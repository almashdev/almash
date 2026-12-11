const abs = (f, p) => (/^https?:/.test(p) ? p : f.url.replace(/\/$/, '') + (p === '/' ? '/' : p));
const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
export function llmsTxt(f) {
    const out = [`# ${f.name}`, '', `> ${plain(f.summary)}`, ''];
    for (const s of f.sections) {
        if (!s.links.length)
            continue;
        out.push(`## ${s.title}`, ...s.links.map((l) => `- [${l.name}](${abs(f, l.path)})${l.note ? `: ${plain(l.note)}` : ''}`), '');
    }
    out.push('## Full facts', `- [Facts in full](${abs(f, '/llms-full.txt')})`, '');
    return out.join('\n');
}
export function llmsFull(f) {
    const rows = [['Name', f.name], ['Website', f.url], ['Address', f.address], ['Service area', f.serviceArea], ['Hours', f.hours], ['Phone', f.phone], ['Email', f.email], ['Last updated', f.updated], ...(f.facts ?? [])];
    const out = [`# ${f.name}: facts`, '', plain(f.summary), '', '## Key facts', ...rows.filter(([, v]) => v).map(([k, v]) => `- ${k}: ${plain(String(v))}`), ''];
    for (const s of f.sections)
        if (s.links.length)
            out.push(`## ${s.title}`, ...s.links.map((l) => `- [${l.name}](${abs(f, l.path)})${l.note ? `: ${plain(l.note)}` : ''}`), '');
    if (f.faq?.length)
        out.push('## Frequently asked questions', ...f.faq.flatMap((q) => ['', `### ${plain(q.question)}`, plain(q.answer)]), '');
    return out.join('\n');
}
