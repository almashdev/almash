import { Refused } from "./core.js";
/**
 * A route's answer to a file, for the website and the app: { ok: true, ... } is the result ({ ok: true, data } gives data), a
 * refusal is shown in the server's own words, and a busy server (429, 5xx) is tried again. A page instead of an answer is a refusal.
 */
export function readAnswer(status, text, words) {
    if (status === 0 || status === 408 || status === 425 || status === 429 || status >= 500)
        throw new Error('busy');
    let j = null;
    try {
        const v = JSON.parse(text);
        if (v && typeof v === 'object')
            j = v;
    }
    catch { /* not an answer */ }
    if (status < 300 && j && j.ok !== false && !j.error)
        return j.data && typeof j.data === 'object' ? j.data : j;
    // "Only the crew can add photos." is for the person; "not_allowed" is not
    const said = [j?.message, j?.error].find((x) => typeof x === 'string' && x.includes(' '));
    throw new Refused(said ?? (status === 401 ? words.signIn : words.refused));
}
