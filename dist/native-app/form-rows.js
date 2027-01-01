/** The fields that stay away for now, and for each set of rows the field its button follows (null once every row is open).
 *  A row somebody filled in (by voice, or before) is always shown. */
export function foldRows(repeat, more, saved, typed) {
    const hidden = new Set();
    const after = repeat.map((r, k) => {
        const filled = r.rows.reduce((n, ids, i) => (ids.some((id) => typed[id] !== saved[id]) ? i + 1 : n), 0);
        const shown = Math.min(r.rows.length, Math.max(1, r.open + (more[k] ?? 0), filled));
        for (const id of r.rows.slice(shown).flat())
            hidden.add(id);
        return shown < r.rows.length ? r.rows[shown - 1]?.at(-1) ?? null : null;
    });
    return { hidden, after };
}
