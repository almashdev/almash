// Shown the instant a portal page starts loading, so the page responds at once: the brand line-draw, then rows shaped like a table.
export default function Loading() {
  return (
    <div aria-busy="true">
      <div className="h-loader" role="status" aria-live="polite">
        <svg className="logo-line" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true" focusable="false"><circle pathLength="1" cx="32" cy="32" r="22" /><path pathLength="1" d="M20 42 L32 18 L44 42 M25 34 H39" /></svg>
        <span className="sr-only">Loading</span>
      </div>
      <span className="h-skel h-skel--h1" aria-hidden="true" />
      {Array.from({ length: 6 }, (_, i) => <span key={i} className="h-skel h-skel--row" aria-hidden="true" style={{ animationDelay: `${i * 40}ms` }} />)}
    </div>
  );
}
