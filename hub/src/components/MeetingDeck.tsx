// The staff meeting's slides (0017), as read on the meeting page; the call page shows the same slides in sync.
export interface Slide { key: string; title: string; points: Array<{ label: string; value: string }>; lines: string[]; candidates?: Array<{ ref: string; label: string }>; pick_ref?: string | null }

export function DeckView({ slides }: { slides: Slide[] }) {
  return (
    <ol className="h-deck">
      {slides.map((s) => (
        <li key={s.key} className="h-deck__slide" data-testid={`slide-${s.key}`}>
          <h3>{s.title}</h3>
          {s.points.length > 0 && <dl className="h-deck__points">{s.points.map((p) => <div key={p.label}><dt className="small muted">{p.label}</dt><dd>{p.value}</dd></div>)}</dl>}
          {s.lines.length > 0 && <ul className="small">{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
        </li>
      ))}
    </ol>
  );
}
