// The rules a public picture keeps: an alt attribute, WebP (or AVIF, or a drawing) under 200 KB and a file name that says what
// it shows, at an address crawlers may read. Pure; bin/image-audit.mjs runs it on an app's files or on a running site.

export const IMAGE_MAX_BYTES = 200_000;

export interface PageImage { url: string; alt: string | null }
const attr = (tag: string, name: string) => { const m = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? (m[1] ?? m[2] ?? '').replace(/&amp;/g, '&') : null; };

/** Every picture of a page: the src and the largest srcset choice of each img, with its alt text (null: no alt attribute). */
export function imagesOf(html: string): PageImage[] {
  return (html.match(/<img\b[^>]*>/gi) ?? []).flatMap((tag) => {
    const last = attr(tag, 'srcset')?.split(',').at(-1)?.trim().split(/\s+/)[0];
    return [...new Set([attr(tag, 'src'), last].filter((u): u is string => !!u && !u.startsWith('data:')))].map((url) => ({ url, alt: attr(tag, 'alt') }));
  });
}

/** What is wrong with a page's img tags: no alt attribute, or a picture under `needsText` (a product photo) that has alt text nowhere on the page. */
export function altProblems(imgs: PageImage[], needsText?: RegExp): string[] {
  const told = new Set(imgs.filter((i) => i.alt).map((i) => i.url));
  return [...new Set(imgs.filter((i) => i.alt === null || (!i.alt && !!needsText?.test(i.url) && !told.has(i.url))).map((i) => `${i.url}: no alt text`))];
}

// tab, phone, app, share and email pictures may be PNG: browsers, social sites and mail programs ask for them that way
const FIXED_FORMAT = /(^|\/)(favicon|apple-icon|apple-touch-icon|icon|logo-email|og|opengraph-image|twitter-image|share)([-_.@][\w.@-]*)?$/i;

/** What is wrong with one picture file. */
export function fileProblem(url: string, r: { status: number; type: string; bytes: number }): string | null {
  const path = new URL(url, 'https://x').pathname, name = decodeURIComponent(path.split('/').at(-1) ?? '');
  if (r.status !== 200) return `answers ${r.status}`;
  if (path.startsWith('/api/')) return 'its address is closed to crawlers (/api/)';
  if (r.bytes > IMAGE_MAX_BYTES) return `${Math.round(r.bytes / 1000)} KB, over ${IMAGE_MAX_BYTES / 1000}`;
  if (!/^image\/(webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/.test(r.type) && !FIXED_FORMAT.test(path) && !/[-_](e?mail)\.png$|(^|\/)emails?\/[^/]+\.png$/i.test(path)) return `${r.type || 'unknown type'}, not WebP`;
  if (/^(img|dsc|dscn|pxl|image)[_-]?\d+/i.test(name) || /^[0-9a-f-]{12,}\.\w+$/i.test(name)) return 'its file name says nothing';
  return null;
}
