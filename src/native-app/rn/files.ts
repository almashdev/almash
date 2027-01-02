import type { Answer } from '../api-core';
import type { ActResult, FileOut } from '../view';
import { pickProblem, safeName, uploadParts, utiOf, type Picked } from '../files-logic';

// Files in the app (REQ-094), with no WebView and no browser: a PDF is chosen with the phone's own document picker and sent
// as multipart to the same view act (the server reads the type from the bytes, like the website). A download is a short-lived
// signed link the server made for this person: saved to the app's cache, then the share sheet (Files, Mail, Print, AirDrop).
// expo-document-picker, expo-file-system and expo-sharing are optional peers: a brand without them still builds, and a file
// field or download then says so in plain words instead of crashing. Metro treats a require inside try/catch as optional.
const need = 'This app build cannot use files yet. Update the app.';
const picker = () => { try { return require('expo-document-picker') as typeof import('expo-document-picker'); } catch { return null; } };
const fsys = () => { try { return require('expo-file-system') as typeof import('expo-file-system'); } catch { return null; } };
const sharing = () => { try { return require('expo-sharing') as typeof import('expo-sharing'); } catch { return null; } };

/** Open the document picker. Answers the file, a plain-words problem, or nothing when the person cancelled. */
export async function pickFile(accept: string, maxBytes: number): Promise<{ file: Picked } | { problem: string } | null> {
  const dp = picker(), fs = fsys();
  if (!dp || !fs) return { problem: need };
  const r = await dp.getDocumentAsync({ type: accept, copyToCacheDirectory: true, multiple: false }).catch(() => null);
  const a = r && !r.canceled ? r.assets[0] : null;
  if (!a) return null;
  const size = a.size ?? new fs.File(a.uri).size ?? 0;
  const mime = a.mimeType ?? (/\.pdf$/i.test(a.name) ? 'application/pdf' : '');
  const problem = pickProblem(size, maxBytes, mime, accept);
  return problem ? { problem } : { file: { picked: true, uri: a.uri, name: a.name, mime, size } };
}

export type UploadConfig = {
  /** The API base, for example https://brand.example/api/m/v1. */
  base: string;
  getToken: () => Promise<string | null>;
  /** Extra headers on every upload, for example the build number. */
  headers?: () => Record<string, string>;
  /** Shown when the server answers 413. */
  tooLarge?: string;
};
/** The brand's `upload(pathAndQuery, values)`: POST as multipart with the same bearer token as every other call. */
export function createUpload(cfg: UploadConfig) {
  return async function upload(pathAndQuery: string, values: Record<string, unknown>): Promise<Answer<ActResult>> {
    const token = await cfg.getToken();
    const body = new FormData();
    for (const [k, v] of uploadParts(values)) body.append(k, v as unknown as Blob);
    const headers: Record<string, string> = { accept: 'application/json', ...cfg.headers?.() };
    if (token) headers.authorization = `Bearer ${token}`;
    try {
      const r = await fetch(`${cfg.base}${pathAndQuery}`, { method: 'POST', headers, body });
      const j = (await r.json().catch(() => null)) as Answer<ActResult> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: r.status === 413 ? cfg.tooLarge ?? 'The file is too large. Choose a smaller one.' : 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  };
}

/** Download a signed file link into the cache, then open the share sheet. */
export async function saveAndShare(f: FileOut): Promise<{ ok: boolean; message?: string }> {
  const fs = fsys(), sh = sharing();
  if (!fs || !sh) return { ok: false, message: need };
  try {
    const dest = new fs.File(fs.Paths.cache, safeName(f.name));
    if (dest.exists) dest.delete();
    const got = await fs.File.downloadFileAsync(f.url, dest, { idempotent: true });
    if (!(await sh.isAvailableAsync())) return { ok: false, message: 'This phone cannot share files from the app.' };
    await sh.shareAsync(got.uri, { mimeType: f.mime, UTI: utiOf(f.mime), dialogTitle: f.name });
    return { ok: true };
  } catch {
    return { ok: false, message: 'That file could not be downloaded. Check your signal and try again.' };
  }
}
