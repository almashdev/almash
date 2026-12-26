/** "/a/b?x=1#id" -> { path: "/a/b?x=1", hash: "id" }. */
export function splitHash(to) {
    const i = to.indexOf('#');
    return i < 0 ? { path: to, hash: '' } : { path: to.slice(0, i), hash: to.slice(i + 1) };
}
/** The anchor id when `to` points inside the screen at `here` ("#id" or "<here>#id"); else null. Query strings are ignored for the comparison. */
export function localAnchor(to, here) {
    const { path, hash } = splitHash(to);
    if (!hash)
        return null;
    const bare = (p) => p.split('?')[0] ?? '';
    return path === '' || bare(path) === bare(here) ? hash : null;
}
/** The index of the top level block with this id (a title block, when the doc has a title, shifts rows by `offset`). */
export function anchorIndex(blocks, id, offset = 0) {
    const i = blocks.findIndex((b) => b.id === id);
    return i < 0 ? -1 : i + offset;
}
