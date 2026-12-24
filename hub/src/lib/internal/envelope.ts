/** The body of every /internal/v1 answer. The fields of an object are at the top level as well as under `data`: five businesses
 *  read `assertion` and `active` at the top level, and their staff could not sign in while the answer sat only under `data`. */
export const envelopeBody = (data: unknown) =>
  ({ ...(data && typeof data === 'object' && !Array.isArray(data) ? data : {}), data, next_cursor: null, as_of: new Date().toISOString() });
