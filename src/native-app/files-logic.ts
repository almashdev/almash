// Files in the native app (REQ-094): pure helpers with no React Native import, so they run under node --test. The native
// parts are in rn/files.ts: the document picker for uploads, the cache and the share sheet for downloads.

/** A file picked on the phone, held in a form until it is sent. The bytes stay on disk; only the uri travels to the upload. */
export type Picked = { picked: true; uri: string; name: string; mime: string; size: number };
export const isPicked = (v: unknown): v is Picked => !!v && typeof v === 'object' && (v as Picked).picked === true && typeof (v as Picked).uri === 'string';
export const hasFile = (values: Record<string, unknown>): boolean => Object.values(values).some(isPicked);

/** Why a picked file cannot go, in plain words, or null. The server checks again (type from the bytes, size). */
export function pickProblem(size: number, maxBytes: number, mime: string, accept: string): string | null {
  const pdf = accept === 'application/pdf';
  if (size <= 0) return 'That file is empty. Choose another one.';
  if (size > maxBytes) return `The file is over ${Math.round(maxBytes / 1024 / 1024)} MB. Choose a smaller ${pdf ? 'PDF' : 'file'}.`;
  if (pdf && mime && mime !== 'application/pdf') return 'Only PDF files can be uploaded.';
  return null;
}
/** The size of a picked file for the form: "2.4 MB" or "180 KB". */
export const sizeText = (n: number): string => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export type Part = string | { uri: string; name: string; type: string };
/** The multipart parts of a form with a file: text as text (a ticked switch is "on", like a web form), the file by its uri. */
export function uploadParts(values: Record<string, unknown>): Array<[string, Part]> {
  const out: Array<[string, Part]> = [];
  for (const [k, v] of Object.entries(values)) {
    if (isPicked(v)) out.push([k, { uri: v.uri, name: safeName(v.name), type: v.mime || 'application/octet-stream' }]);
    else if (v === true) out.push([k, 'on']);
    else if (typeof v === 'string' || typeof v === 'number') out.push([k, String(v)]);
  }
  return out;
}
/** A name safe to keep in the app's cache: letters, digits, dot, dash and underscore. */
export function safeName(name: string): string {
  const n = name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(-100);
  return n || 'file';
}
/** The iPhone's type id for the share sheet. */
export const utiOf = (mime: string): string | undefined => ({ 'application/pdf': 'com.adobe.pdf', 'text/csv': 'public.comma-separated-values-text' } as Record<string, string>)[mime.split(';')[0]!.trim()];
