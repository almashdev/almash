import Link from 'next/link';
import { RANGES, bucketLabel, gameName, niceMax, share, type GameRow, type LeadDashboardData } from './model.ts';

// One dashboard for every lead source (REQ-112): game plays, forms, chat, calls and the rest in one table, with today, 7, 30, 90
// days and all time, and a chart. A server component; the brand gives the page address, its words for a request and a win, and
// its colours (--akld-*). Admin and each role that works leads show the same one.
/** The brand's words: a request, a win, and what the money and the discount are (BuyBack pays sellers, and adds bonuses). */
export interface DashWords { request: string; win: string; money?: string; off?: string }
const money = (cents: number, currency: string) => new Intl.NumberFormat('en-CA', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(cents / 100);
const W = 720, H = 260, L = 48, B = 36, T = 8;

function Chart({ d, words }: { d: LeadDashboardData; words: DashWords }) {
  const series = [{ k: 'captured', label: 'Leads' }, { k: 'requested', label: words.request }, { k: 'booked', label: words.win }, ...(d.totals.seen ? [{ k: 'seen', label: 'Game plays' }] : [])] as Array<{ k: 'captured' | 'requested' | 'booked' | 'seen'; label: string }>;
  const n = d.series.length, max = niceMax(Math.max(0, ...d.series.flatMap((p) => series.map((s) => p[s.k]))));
  const x = (i: number) => L + (n < 2 ? (W - L) / 2 : (i * (W - L - 8)) / (n - 1)), y = (v: number) => T + (H - T - B) * (1 - v / max);
  const every = Math.max(1, Math.ceil(n / 5));
  return (
    <figure className="akld-chart" data-testid="lead-dashboard-chart">
      <figcaption>{series.map((s) => <span key={s.k} className={`akld-key akld-key--${s.k}`}>{s.label}</span>)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Leads over time: ${d.totals.captured} leads, ${d.totals.requested} ${words.request.toLowerCase()}, ${d.totals.booked} ${words.win.toLowerCase()}`}>
        {[0, 1, 2, 3, 4].map((i) => <g key={i}><line x1={L} x2={W} y1={y((max * i) / 4)} y2={y((max * i) / 4)} className="akld-grid" /><text x={L - 6} y={y((max * i) / 4) + 4} textAnchor="end">{(max * i) / 4}</text></g>)}
        {d.series.map((p, i) => ((n - 1 - i) % every === 0 ? <text key={p.at} x={x(i)} y={H - 8} textAnchor={i === n - 1 && n > 1 ? 'end' : i === 0 && n > 1 ? 'start' : 'middle'}>{bucketLabel(p.at, d.unit)}</text> : null))}
        {series.map((s) => (n < 2
          ? d.series.map((p) => <circle key={s.k + p.at} cx={x(0)} cy={y(p[s.k])} r="4" className={`akld-dot akld-dot--${s.k}`} />)
          : <polyline key={s.k} className={`akld-line akld-line--${s.k}`} points={d.series.map((p, i) => `${x(i).toFixed(1)},${y(p[s.k]).toFixed(1)}`).join(' ')} />))}
      </svg>
    </figure>);
}

function Games({ rows, name, head, win }: { rows: GameRow[]; name: (r: GameRow) => string; head: string; win: string }) {
  return (
    <div className="akld-scroll" tabIndex={0} role="group" aria-label={head}><table className="akld-table"><thead><tr><th scope="col">{head}</th><th scope="col">Plays</th><th scope="col">Claims</th><th scope="col">{win}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={name(r)}><th scope="row">{name(r)}</th><td data-l="Plays">{r.plays}</td><td data-l="Claims">{r.claims}</td><td data-l={win}>{r.booked}</td></tr>)}</tbody></table></div>);
}

export function LeadDashboard({ d, base, words = { request: 'Requests', win: 'Bookings' }, currency = 'CAD', gameNames = {} }:
  { d: LeadDashboardData; base: string; words?: DashWords; currency?: string; gameNames?: Record<string, string> }) {
  const t = d.totals, games = d.games.plays > 0, off = d.sources.some((s) => s.discount_cents > 0);
  return (
    <section className="akld" data-testid="lead-dashboard" aria-label="Leads dashboard">
      <nav className="akld-ranges" aria-label="Range">{RANGES.map(([r, l]) => <Link key={r} prefetch={false} scroll={false} href={r === '30' ? base : `${base}${base.includes('?') ? '&' : '?'}range=${r}`} aria-current={r === d.range ? 'page' : undefined}>{l}</Link>)}</nav>
      <dl className="akld-tiles">
        <div><dt>Leads</dt><dd>{t.captured}</dd></div>
        <div><dt>{words.request}</dt><dd>{t.requested}<small>{share(t.requested, t.captured)} of leads</small></dd></div>
        <div><dt>{words.win}</dt><dd>{t.booked}<small>{share(t.booked, t.requested)} of {words.request.toLowerCase()}</small></dd></div>
        <div><dt>{words.money ?? 'Revenue'}</dt><dd>{money(t.revenue_cents, currency)}{t.discount_cents > 0 && <small>{words.off ?? 'Discounts'} {money(t.discount_cents, currency)}</small>}</dd></div>
      </dl>
      <Chart d={d} words={words} />
      {d.sources.length === 0 ? <p className="akld-empty">No leads in this range.</p> : (
        <div className="akld-scroll" tabIndex={0} role="group" aria-label="Leads by source"><table className="akld-table" data-testid="lead-dashboard-sources">
          <thead><tr><th scope="col">Source</th>{games && <th scope="col">Plays</th>}<th scope="col">Leads</th><th scope="col">Followed up</th><th scope="col">{words.request}</th><th scope="col">{words.win}</th><th scope="col">{words.money ?? 'Revenue'}</th>{off && <th scope="col">{words.off ?? 'Discounts'}</th>}</tr></thead>
          <tbody>{d.sources.map((s) => <tr key={s.label}><th scope="row">{s.label}</th>{games && <td data-l="Plays">{s.seen || ''}</td>}<td data-l="Leads">{s.captured}</td><td data-l="Followed up">{s.followed}</td><td data-l={words.request}>{s.requested}</td><td data-l={words.win}>{s.booked}</td><td data-l={words.money ?? 'Revenue'}>{money(s.revenue_cents, currency)}</td>{off && <td data-l={words.off ?? 'Discounts'}>{money(s.discount_cents, currency)}</td>}</tr>)}</tbody>
        </table></div>)}
      {games && (
        <details className="akld-games" data-testid="lead-dashboard-games"><summary>Discount games: {d.games.plays} plays, {d.games.claims} claimed</summary>
          <Games rows={d.games.by_game} name={(r) => gameNames[r.game ?? ''] ?? gameName(r.game)} head="Game" win={words.win} />
          {d.games.by_prize.length > 0 && <Games rows={d.games.by_prize} name={(r) => r.prize ?? ''} head="Prize" win={words.win} />}
        </details>)}
    </section>);
}
