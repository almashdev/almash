// Expo 58's fetch sends a form as bytes and refuses React Native's way of naming a file ({ uri, name, type }), so every photo,
// PDF and recording ended in "No connection". Each such part now also carries the way to read its bytes, which that fetch
// takes. One place for every form in the app, the brand's own included.
let done = false;
export function readableFormFiles(): void {
  if (done || typeof FormData === 'undefined') return;
  done = true;
  const append = FormData.prototype.append as (this: FormData, ...a: unknown[]) => void;
  FormData.prototype.append = function (this: FormData, name: string, value: unknown, ...more: unknown[]) {
    const v = value as { uri?: unknown; bytes?: unknown } | null;
    const part = v && typeof v === 'object' && typeof v.uri === 'string' && !('bytes' in v) && !(v instanceof Blob)
      ? { ...v, bytes: async () => { const fs = require('expo-file-system') as typeof import('expo-file-system'); return new fs.File(v.uri as string).bytes(); } } : value;
    return append.call(this, name, part, ...more);
  } as typeof FormData.prototype.append;
}
