/** Without tab locks (an old browser) a row untouched this long is taken over; the server's key catches a double. */
export const IDLE = 2 * 60 * 1000;
export function tabStore(rows, tab, o) {
    const now = o.now ?? Date.now;
    return {
        async claim(owner, oldest) {
            await o.ready;
            // rows first, then the open tabs: a tab is open before it writes, so a row's tab that is not open has closed
            const seen = new Set((await rows.all()).map((r) => r.tab));
            const open = await o.open();
            const at = now();
            const free = (r) => r.tab === tab || (open ? seen.has(r.tab) && !open.has(r.tab) : r.at < at - IDLE);
            return rows.change((list) => {
                const bad = (r) => r.born < oldest || (owner !== null && r.owner !== owner);
                const mine = owner === null ? [] : list.filter((r) => !bad(r) && free(r));
                return { del: list.filter(bad).map((r) => r.id), put: mine.filter((r) => r.tab !== tab).map((r) => ({ ...r, tab, at })), out: mine.map(({ tab: _t, at: _a, ...e }) => e) };
            });
        },
        async put(e) { await o.ready; await rows.put({ ...e, tab, at: now() }); },
        del: (ids) => rows.del(ids),
        wipe: () => rows.wipe()
    };
}
