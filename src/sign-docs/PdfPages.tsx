'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Field, Kind } from './model.ts';
import { drawPage, openPdf, pageShapes, type PdfDoc } from './pdf-view.ts';

export const boxAt = (f: Pick<Field, 'x' | 'y' | 'w' | 'h'>): CSSProperties => ({ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` });
/** The words in a place, sized as the PDF prints them. */
export const PlaceText = ({ kind, h, children }: { kind: Kind; h: number; children: string }) => {
  const hand = kind === 'signature' || kind === 'initials';
  return <span className="sd-words" data-hand={hand || undefined} style={{ fontSize: `min(${(h * 72).toFixed(2)}cqh, ${kind === 'signature' ? 3 : hand ? 1.9 : 1.35}cqh)` }}>{children}</span>;
};

/** The pages of a PDF, one under the other, each drawn when it comes near the screen. `over` puts boxes on a page: its box has
 *  the size of the page, so a place in parts of the page is a plain percentage. */
export function PdfPages({ url, over, onReady, vendor }: { url: string; over: (page: number) => ReactNode; onReady?: (doc: PdfDoc) => void; vendor?: string }) {
  const [doc, setDoc] = useState<{ pdf: PdfDoc; shapes: number[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });
  useEffect(() => {
    let off = false;
    openPdf(url, vendor).then(async (pdf) => { const shapes = await pageShapes(pdf); if (!off) { setDoc({ pdf, shapes }); ready.current?.(pdf); } }).catch((e: unknown) => { console.error(`sign-docs: the PDF was not shown: ${(e as Error).message}`); if (!off) setFailed(true); });
    return () => { off = true; };
  }, [url, vendor]);
  if (failed) return <p role="alert" className="sd-card sd-bad"><span>The PDF could not be shown. Reload the page, or <a href={url}>download the PDF</a>.</span></p>;
  if (!doc) return <p role="status" className="sd-card sd-note">Opening the PDF</p>;
  return (
    <ol className="sd-pages" data-testid="pdf-pages">
      {doc.shapes.map((shape, i) => (
        <li key={i}><p className="sd-small">Page {i + 1} of {doc.shapes.length}</p>
          <div data-page={i + 1} className="sd-page" style={{ aspectRatio: `1 / ${shape}` }}><PageCanvas pdf={doc.pdf} n={i + 1} />{over(i + 1)}</div></li>))}
    </ol>
  );
}
function PageCanvas({ pdf, n }: { pdf: PdfDoc; n: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = new IntersectionObserver((list) => {
      if (!list.some((e) => e.isIntersecting)) return;
      see.disconnect();
      void drawPage(pdf, n, el, Math.min(1800, Math.max(900, el.clientWidth * (window.devicePixelRatio || 1)))).catch(() => setBad(true));
    }, { rootMargin: '600px' });
    see.observe(el);
    return () => see.disconnect();
  }, [pdf, n]);
  return <><canvas ref={ref} role="img" aria-label={`Page ${n} of the document`} className="sd-canvas" />
    {bad && <p role="alert" className="sd-card sd-bad sd-over">Page {n} could not be shown. Download the PDF and read it there before you sign.</p>}</>;
}
