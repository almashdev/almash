'use client';
import { useEffect, useRef } from 'react';
import { play } from "./sound.js";
import { rose } from "./alert-sound.js";
/** A soft cue when the portal's count of things waiting goes up (new alert, chat or lead). Pass the count the server
 *  rendered; the page refreshes itself (the live poll), the count changes and this plays once. Silent on first load,
 *  when the count falls, when muted (MuteButton) and until the person has tapped or pressed a key in the page. */
export function AlertSound({ count, cue = 'reveal' }) {
    const prev = useRef(null);
    useEffect(() => {
        if (rose(prev.current, count))
            play(cue);
        prev.current = count;
    }, [count, cue]);
    return null;
}
