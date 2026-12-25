// REQ-050, REQ-099: the month's ledger of sdk-runner.mjs, made safe against a stop in the middle. All Almash agents share one small limit, so
// whatever is unsure counts as spent: a run that never came back at its full budget, and a ledger that cannot be read as the whole month.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Ledger, periodStart } from './sdk-runner.mjs';

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const good = (f) => { const j = json(f); return /^\d{4}-\d{2}-\d{2}$/.test(j?.period) && Number.isFinite(j.usd) && j.usd >= 0; };

export class SafeLedger extends Ledger {
  load(now = new Date()) {
    const copy = `${this.file}.bak`;
    if (good(this.file) || (!existsSync(this.file) && !existsSync(copy))) return super.load(now);
    if (good(copy)) { copyFileSync(copy, this.file); return super.load(now); }
    return { period: periodStart(now, this.resetDay).toISOString().slice(0, 10), usd: this.creditUsd, runs: 0, days: {} };
  }
  add(usd, now = new Date(), role = '') {
    const j = super.add(usd, now, role);
    copyFileSync(this.file, `${this.file}.bak`);
    return j;
  }
  /** Before a run: what it may cost at most, on disk until settle() writes what it did cost. */
  hold(usd, role = '') { writeFileSync(`${this.file}.hold`, JSON.stringify({ usd, role })); }
  settle(usd, now = new Date(), role = '') { this.add(usd, now, role); this.hold(0); }
  /** At the start: a run that the last stop cut off is counted at its full budget (`most` when even that cannot be read). Returns the amount. */
  recover(now = new Date(), most = 0) {
    const f = `${this.file}.hold`;
    if (!existsSync(f)) return 0;
    const h = json(f), usd = Number.isFinite(h?.usd) ? h.usd : most;
    if (usd > 0) this.settle(usd, now, h?.role ?? '');
    return usd;
  }
}
