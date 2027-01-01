export function parseRange(header, size) {
    if (!header)
        return null;
    const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
    if (!m || (m[1] === '' && m[2] === ''))
        return 'bad';
    let start, end;
    if (m[1] === '') {
        const n = Number(m[2]);
        if (n === 0)
            return 'bad';
        start = Math.max(0, size - n);
        end = size - 1;
    }
    else {
        start = Number(m[1]);
        end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= size || start > end)
        return 'bad';
    return { start, end };
}
