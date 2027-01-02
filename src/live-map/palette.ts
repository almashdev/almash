// The map's colours come from the page: live-map.css sets --lm-* for light and dark and a brand overrides any of them. The map
// itself draws on a canvas, so the values are read once and turned into rgb (a brand may write oklch or color-mix).
export const COLOURS = ['water', 'land', 'land-2', 'shore', 'border', 'park', 'road', 'road-2', 'highway', 'label', 'label-2', 'halo', 'visitor', 'past', 'hot', 'warm', 'cool', 'order', 'bubble', 'bubble-ink'] as const;
export type Palette = Record<(typeof COLOURS)[number], string>;
/** The defaults of live-map.css, for the native app and for a page without the stylesheet. */
export const LIGHT: Palette = {
  water: '#c4d8e6', land: '#f3f1ea', 'land-2': '#faf9f5', shore: '#9dbacd', border: '#a9a698', park: '#dbe8cf', road: '#dedacd', 'road-2': '#cbc5b3', highway: '#d9a54a', label: '#33383f', 'label-2': '#666c75', halo: '#ffffff',
  visitor: '#0b7fa6', past: '#7a8290', hot: '#cf2338', warm: '#b45f06', cool: '#4056c4', order: '#1c7c47', bubble: '#ffffff', 'bubble-ink': '#15181d'
};
export const DARK: Palette = {
  water: '#080b11', land: '#151b26', 'land-2': '#1b2331', shore: '#33455f', border: '#55678a', park: '#14231f', road: '#2b3547', 'road-2': '#56637b', highway: '#b08b55', label: '#c9d3e3', 'label-2': '#8d9bb2', halo: '#0b0e14',
  visitor: '#22d3ee', past: '#8b98ae', hot: '#fb7185', warm: '#fbbf24', cool: '#a5b4fc', order: '#34d399', bubble: '#101826', 'bubble-ink': '#eef2f8'
};

let ctx: CanvasRenderingContext2D | null | undefined;
/** Any CSS colour as [r, g, b, a], or null. */
export function rgba(css: string): [number, number, number, number] | null {
  if (!css || typeof document === 'undefined') return null;
  if (ctx === undefined) { const c = document.createElement('canvas'); c.width = c.height = 1; ctx = c.getContext('2d', { willReadFrequently: true }); }
  if (!ctx) return null;
  ctx.fillStyle = '#010203'; ctx.fillStyle = css;
  if (ctx.fillStyle === '#010203') return null;
  ctx.clearRect(0, 0, 1, 1); ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
}
export function readPalette(el: Element, dark: boolean): Palette {
  const cs = getComputedStyle(el), base = dark ? DARK : LIGHT;
  return Object.fromEntries(COLOURS.map((k) => {
    const c = rgba(cs.getPropertyValue(`--lm-${k}`).trim());
    return [k, c ? `rgb(${c[0]},${c[1]},${c[2]})` : base[k]];
  })) as Palette;
}
/** Whether the page around `el` is dark: the first background behind it that is painted. No setting to keep in step. */
export function pageIsDark(el: Element): boolean {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const c = rgba(getComputedStyle(n).backgroundColor);
    if (c && c[3] > 0.5) return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 < 0.4;
  }
  return false;
}
export interface PinLook { kind: 'visitor' | 'lead' | 'order'; live: boolean; level: 'hot' | 'warm' | 'cool' | null; colour?: string | null }
export function pinColour(p: PinLook, c: Palette): string {
  if (p.colour) return p.colour;
  if (p.kind === 'order') return c.order;
  if (p.kind === 'lead') return c[p.level ?? 'cool'];
  return p.live ? c.visitor : c.past;
}
