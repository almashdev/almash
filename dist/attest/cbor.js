export function decodeCbor(buf) {
    let p = 0;
    const need = (n) => { if (p + n > buf.length)
        throw new Error('cbor: truncated'); };
    const len = (ai) => {
        if (ai < 24)
            return ai;
        const n = ai === 24 ? 1 : ai === 25 ? 2 : ai === 26 ? 4 : 0;
        if (!n)
            throw new Error('cbor: unsupported length');
        need(n);
        let v = 0;
        for (let i = 0; i < n; i++)
            v = v * 256 + buf[p++];
        return v;
    };
    const item = (depth) => {
        if (depth > 8)
            throw new Error('cbor: too deep');
        need(1);
        const b = buf[p++], major = b >> 5, ai = b & 31;
        if (major === 7) {
            if (ai === 20)
                return false;
            if (ai === 21)
                return true;
            if (ai === 22)
                return null;
            throw new Error('cbor: unsupported simple value');
        }
        const n = len(ai);
        switch (major) {
            case 0: return n;
            case 1: return -1 - n;
            case 2: {
                need(n);
                const v = buf.slice(p, p + n);
                p += n;
                return v;
            }
            case 3: {
                need(n);
                const v = new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(p, p + n));
                p += n;
                return v;
            }
            case 4: {
                if (n > 1000)
                    throw new Error('cbor: too long');
                const a = [];
                for (let i = 0; i < n; i++)
                    a.push(item(depth + 1));
                return a;
            }
            case 5: {
                if (n > 1000)
                    throw new Error('cbor: too long');
                const o = {};
                for (let i = 0; i < n; i++) {
                    const k = item(depth + 1);
                    if (typeof k !== 'string')
                        throw new Error('cbor: map keys must be text');
                    o[k] = item(depth + 1);
                }
                return o;
            }
            default: throw new Error('cbor: unsupported type');
        }
    };
    const v = item(0);
    if (p !== buf.length)
        throw new Error('cbor: trailing bytes');
    return v;
}
