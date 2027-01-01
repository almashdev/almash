// The tick's look at the own domains of personal pages (REQ-115): the TXT record _page-verify.<domain> holds the page's token.
export const verifyName = (domain) => `_page-verify.${domain}`;
const GONE = new Set(['ENOTFOUND', 'ENODATA']);
export async function checkPageDomains(db, txt) {
    const due = await db.rpc('page_domains_due');
    let verified = 0;
    for (const d of due) {
        let found;
        try {
            found = (await txt(verifyName(d.domain))).some((parts) => parts.join('').trim() === d.token);
        }
        catch (e) {
            found = GONE.has(String(e.code)) ? false : null;
        }
        await db.rpc('page_domain_result', { p: { id: d.id, domain: d.domain, found } });
        if (found)
            verified++;
    }
    return { checked: due.length, verified };
}
