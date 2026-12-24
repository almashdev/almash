/** A browser's own description as plain words: "Chrome on Windows". Unknown ones stay "A browser". */
export function deviceName(ua: string | null | undefined): string {
  const u = ua ?? '';
  const browser = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\/|FxiOS/.test(u) ? 'Firefox' : /Chrome\/|CriOS/.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'A browser';
  const on = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'a Mac' : /Linux|CrOS/.test(u) ? 'Linux' : '';
  return on ? `${browser} on ${on}` : browser;
}
