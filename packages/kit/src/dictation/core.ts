// REQ-112 (CarmaCars REQ-1190, REQ-745): pure helpers for speaking into a long text box. No DOM, so they are tested.

/** Adds spoken text to what is typed: one space between, nothing doubled, capped at the field's length. What is typed is never cut. */
export function joinSpoken(typed: string, spoken: string, max = Infinity): string {
  const s = spoken.replace(/\s+/g, ' ').trim();
  if (!s) return typed;
  const base = typed.replace(/\s+$/, '');
  return base.length >= max ? typed : (base ? `${base} ${s}` : s).slice(0, max);
}

/** The first recording type this browser can make (Chrome and Firefox: WebM or Ogg; Safari: MP4), or '' to let it choose. */
export function pickRecorderType(can: (t: string) => boolean): string {
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'].find((t) => can(t)) ?? '';
}

/** The longest recording: 5 minutes (about 2.4 MB at 64 kbit/s). */
export const MAX_RECORD_SECONDS = 300;
export const MAX_VOICE_BYTES = 10 * 1024 * 1024;
export const VOICE_DAILY_CAP = 60;

/** Runs of 13 to 19 digits (with spaces or dashes) are a card number: replaced, never kept. */
export function maskNumbers(s: string): string {
  return s.replace(/\b\d(?:[ -]?\d){12,18}\b/g, '[number removed]');
}

/** The audio kind read from the bytes, never from the file name. */
export function audioKind(b: Uint8Array): { ext: 'webm' | 'ogg' | 'm4a' | 'wav' | 'mp3'; mime: string } | null {
  const at = (i: number, s: string) => [...s].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { ext: 'webm', mime: 'audio/webm' };
  if (at(0, 'OggS')) return { ext: 'ogg', mime: 'audio/ogg' };
  if (at(4, 'ftyp')) return { ext: 'm4a', mime: 'audio/mp4' };
  if (at(0, 'RIFF') && at(8, 'WAVE')) return { ext: 'wav', mime: 'audio/wav' };
  if (at(0, 'ID3') || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0)) return { ext: 'mp3', mime: 'audio/mpeg' };
  return null;
}

/** The room kept free at the foot of a text box while its Speak button stands there, in pixels. */
export const VOICE_ROOM = 48;

/** Where the Speak button's lower edge goes: inside the foot of the box, never under it, where the button that saves or sends is.
 *  A box that runs below the window keeps the button at the window's edge; null when the foot has gone above it. */
export function voiceSpot(box: { top: number; bottom: number; left: number; width: number }, windowHeight: number): { foot: number; left: number; width: number } | null {
  const foot = Math.min(box.bottom - 6, windowHeight - 8);
  return foot < Math.max(0, box.top) + VOICE_ROOM - 6 ? null : { foot, left: Math.max(8, box.left + 6), width: box.width - 12 };
}
