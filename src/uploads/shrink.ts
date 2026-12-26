import { Refused, type Words } from './core.ts';

// A picked photo as a standard JPEG before it goes: at most 2000 px, upright, location data gone. PDFs, videos and anything
// that is not a photo go as they are.
export const LONG_SIDE = 2000;
const TARGET = 3 * 1024 * 1024;
export const fitScale = (w: number, h: number, long = LONG_SIDE): number => Math.min(1, long / Math.max(w, h, 1));
export const isPhoto = (f: { type?: string; name?: string }): boolean => /^image\/(?!svg|gif)/i.test(f.type ?? '') || (!f.type && /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name ?? ''));

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try { return await createImageBitmap(file); } catch { /* Safari's image element reads HEIC where the call above does not */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight });
  } finally { URL.revokeObjectURL(url); }
}

export async function smaller(file: File, words: Pick<Words, 'unreadable'>): Promise<Blob> {
  if (!isPhoto(file)) return file;
  try {
    const src = await decode(file);
    const k = fitScale(src.width, src.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    if ('close' in src) (src as ImageBitmap).close();
    let out: Blob | null = null;
    for (const q of [0.88, 0.8, 0.7, 0.6]) { out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q)); if (out && out.size <= TARGET) break; }
    c.width = c.height = 0;   // iPhones count canvas memory
    if (out) return out;
  } catch { /* below */ }
  throw new Refused(words.unreadable);
}
