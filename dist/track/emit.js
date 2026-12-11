export function emitTrack(detail) {
    const w = window;
    if (!w.__almashBeacon) {
        (w.__almashTrack ??= []).push(detail);
        if (w.__almashTrack.length > 20)
            w.__almashTrack.shift();
        return;
    }
    window.dispatchEvent(new CustomEvent('almash:track', { detail }));
}
/** The beacon has started: the events that waited, in order; later ones come as almash:track events. */
export function takeWaitingTracks() {
    const w = window;
    w.__almashBeacon = true;
    const out = w.__almashTrack ?? [];
    w.__almashTrack = [];
    return out;
}
