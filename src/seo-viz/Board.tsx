import { Ico } from './icons';
import { VizChart, VizChips, VizGauge, VizSpecs, VizStats, VizSwatches, VizTimeline } from './Viz';
import type { VizSection, VizStat, VizTable } from './types';

// REQ-081: an SEO page's data as a board: the key figures first ("At a glance": a score dial and the tiles each section
// marks as key), then one card per section (icon, heading, picture, first paragraph; the rest of the text and a long table
// under "Read more", in the page either way). Headings are h2 (the page's h1 is above). Questions go in VizFaq at the foot.

export function VizBoard({ sections, glanceTitle = 'At a glance', idPrefix = 'vz' }: { sections: VizSection[]; glanceTitle?: string; idPrefix?: string }) {
  if (!sections.length) return null;
  const seen = new Set<string>();
  const glance: VizStat[] = [];
  for (const s of sections) for (const x of s.stats ?? []) {
    const k = `${x.label}|${x.value}`;
    if (x.key && !seen.has(k) && glance.length < 8) { seen.add(k); glance.push({ ...x, icon: x.icon ?? s.icon }); }
  }
  const score = sections.find((s) => s.gauge)?.gauge;
  const showGlance = glance.length >= 3 || (!!score && glance.length > 0);
  // a tile the band already shows is not drawn again in its card
  const shown = showGlance ? seen : new Set<string>();
  return (
    <div className="vz" data-testid="viz-board">
      {showGlance && (
        <aside className="vz-glance" aria-labelledby={`${idPrefix}-glance`}>
          <h2 id={`${idPrefix}-glance`}>{glanceTitle}</h2>
          <div className="vz-glance__grid">{score && <VizGauge {...score} />}<VizStats items={glance} glance /></div>
        </aside>
      )}
      <div className="vz-board">{sections.map((s) => <VizCard key={s.id} s={s} id={`${idPrefix}-${s.id}`} shown={shown} />)}</div>
    </div>
  );
}

const isPairs = (t: VizTable | undefined) => !!t && t.head.length === 2 && t.rows.length <= 10 && t.rows.every((r) => (r[1] ?? '').length <= 70);

export function VizCard({ s: section, id, shown }: { s: VizSection; id: string; shown?: ReadonlySet<string> }) {
  const rest0 = section.stats?.filter((x) => !(x.key && shown?.has(`${x.label}|${x.value}`)));
  const s: VizSection = { ...section, stats: rest0?.length ? rest0 : undefined };
  const pairs = isPairs(s.table);
  const covered = new Set((section.stats ?? []).map((x) => x.label.toLowerCase()));
  const specRows = pairs ? s.table!.rows.filter((r) => !covered.has((r[0] ?? '').toLowerCase())) : [];
  const picture = !!(s.stats?.length || s.gauge || s.chart || s.swatches?.length || s.timeline?.length || specRows.length);
  const table = s.table && !pairs ? s.table : null;
  const tableBelow = !!table && picture;
  const wide = !!(s.timeline?.length || (table && !tableBelow) || (s.chart && s.chart.bars.length > 6) || (s.links?.length ?? 0) > 6 || (s.stats?.length ?? 0) > 4);
  const [lead, ...rest] = s.paras;
  const cut = s.heading.indexOf(': ');
  const head = cut > 0 ? <><span className="vz-card__pre">{s.heading.slice(0, cut)}<span className="vz-vh">: </span></span><span>{s.heading.slice(cut + 2)}</span></> : <span>{s.heading}</span>;
  return (
    <section className={`vz-card${wide ? ' vz-card--wide' : ''}`} aria-labelledby={id} data-viz-section={s.id}>
      <header className="vz-card__head"><span className="vz-card__ico" aria-hidden="true"><Ico name={s.icon} /></span><h2 id={id}>{head}</h2></header>
      {s.gauge && <VizGauge {...s.gauge} />}
      {s.stats && <VizStats items={s.stats} />}
      {specRows.length > 0 && <VizSpecs rows={specRows} />}
      {s.chart && <VizChart c={s.chart} />}
      {s.swatches && <VizSwatches items={s.swatches} />}
      {s.timeline && <VizTimeline items={s.timeline} />}
      {table && !tableBelow && <Table t={table} label={s.heading} />}
      {lead && <p className="vz-card__lead">{lead}</p>}
      {(rest.length > 0 || tableBelow) && (
        <details className="vz-more">
          <summary>{rest.length ? 'Read more' : 'See the full table'}</summary>
          <div className="vz-more__body">{rest.map((p, k) => <p key={k}>{p}</p>)}{tableBelow && <Table t={table!} label={s.heading} />}</div>
        </details>
      )}
      {s.links && s.links.length > 0 && <VizChips links={s.links} label={s.heading} />}
    </section>
  );
}

function Table({ t, label }: { t: VizTable; label: string }) {
  return (
    <div className="vz-table" tabIndex={0} role="region" aria-label={label}>
      <table><thead><tr>{t.head.map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead>
        <tbody>{t.rows.map((r, n) => <tr key={n}>{r.map((x, k) => (k === 0 ? <th key={k} scope="row">{x}</th> : <td key={k} data-label={t.head[k] ?? ''}>{x}</td>))}</tr>)}</tbody></table>
    </div>
  );
}

/** The questions, compact at the foot of the page: two columns on a wide screen. */
export function VizFaq({ items, title = 'Questions', id = 'vz-faq' }: { items: Array<{ question: string; answer: string }>; title?: string; id?: string }) {
  if (!items.length) return null;
  return (
    <section className="vz-faq" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <div className="vz-faq__list">{items.map((q) => <details key={q.question}><summary>{q.question}</summary><p>{q.answer}</p></details>)}</div>
    </section>
  );
}
