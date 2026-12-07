/** A message from the channel, checked: anything else is dropped (a peer cannot send the page something else). */
export function parseMsg(raw) {
    const m = raw;
    if (!m || typeof m !== 'object')
        return null;
    if (m.t === 'slide' && Number.isInteger(m.i) && m.i >= 0 && m.i < 200)
        return { t: 'slide', i: m.i };
    if (m.t === 'ask')
        return { t: 'ask' };
    if (m.t === 'hand' && typeof m.up === 'boolean')
        return { t: 'hand', up: m.up };
    if (m.t === 'chat' && typeof m.id === 'string' && /^[\w-]{4,40}$/.test(m.id) && typeof m.text === 'string' && m.text.trim() && typeof m.at === 'number') {
        return { t: 'chat', id: m.id, text: m.text.trim().slice(0, 500), at: m.at };
    }
    return null;
}
/** Only the presenter moves everyone's slide; anyone may ask for it. */
export function acceptSlide(fromRole, m) {
    return m.t === 'slide' && fromRole === 'presenter';
}
/** The tiles in order: whoever shares a screen first, then the presenter or host, then the others by name; me last. */
export function orderPeople(p) {
    const rank = (x) => (x.screen ? 0 : x.role === 'presenter' || x.role === 'host' ? 1 : x.local ? 3 : 2);
    return [...p].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
/** The session for the ticket the server gave. */
export async function openSession(t) {
    if (t.provider === 'livekit')
        return (await import("./livekit-adapter.js")).livekitSession(t);
    if (t.provider === 'fake')
        return (await import("./fake-adapter.js")).fakeSession(t);
    throw new Error('Calls in the site are off: use the outside call link');
}
