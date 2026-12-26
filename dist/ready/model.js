// "Good to go" or "Not yet" before a rental, a stay or a job starts (kit 0.80.0, REQ-112; reference platform REQ-1367, 1390).
// The brand writes the lines from its own facts, best in the database so that the page, the phone app and the rule that
// refuses the start read one list. This file counts them and says it in words; no React, so tests and the phone app use it.
/** `what` is the start in the brand's words: "the pickup", "check-in", "this job". */
export function readyState(lines, what) {
    const missing = lines.filter((l) => !l.done && !l.optional), extra = lines.filter((l) => !l.done && l.optional), done = lines.filter((l) => l.done);
    const good = missing.length === 0;
    return { good, missing, extra, done,
        title: good ? 'Good to go' : 'Not yet',
        line: good ? `Everything is ready for ${what}.` : missing.length === 1 ? `One thing is left before ${what}.` : `${missing.length} things are left before ${what}.` };
}
/** The sentence a refused start gives: what is missing, in the words of the list. */
export const readyRefusal = (lines, what) => {
    const s = readyState(lines, what);
    return s.good ? null : `${s.line} ${s.missing.map((l) => l.label).join(', ')}.`;
};
