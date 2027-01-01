export class LastGood {
    s = new Map();
    maxAgeMs;
    constructor(maxAgeMs = 24 * 3600_000) { this.maxAgeMs = maxAgeMs; }
    async get(key, fresh, now = Date.now()) {
        try {
            const data = await fresh();
            this.s.set(key, { data, asOf: now });
            return { data, asOf: now, stale: false };
        }
        catch {
            const old = this.s.get(key);
            return old && now - old.asOf <= this.maxAgeMs ? { ...old, stale: true } : null;
        }
    }
}
