/** The shared line as E.164 from what an Admin typed; null when none is set (the setting holds 10 to 15 digits, 0035). */
export function lineE164(typed: string | null | undefined): string | null {
  const d = (typed ?? '').replace(/\D/g, '');
  if (d.length < 10 || d.length > 15) return null;
  return d.length === 10 ? `+1${d}` : `+${d}`;
}
