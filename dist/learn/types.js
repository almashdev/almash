// The shapes of kit learn: guide content, academy content, the investor deck, and what the database functions of
// sql/learn.sql.tmpl answer. Pure types and small constants; safe in the browser, the server and the build scripts.
/** The title of the lesson of pictures every section ends with. */
export const SEE_IT = 'See it';
/** The largest academy picture, in bytes. */
export const MAX_PICTURE_BYTES = 150 * 1024;
/** The fewest questions a section's quiz may have. */
export const MIN_QUESTIONS = 5;
/** The default pass mark, in basis points (8000 is 80%). An Admin changes it in the portal. */
export const DEFAULT_PASS_BPS = 8000;
/** A percentage from basis points, for people: 8000 is "80%". */
export const pct = (bps) => (bps == null ? '' : `${Math.round(bps / 100)}%`);
