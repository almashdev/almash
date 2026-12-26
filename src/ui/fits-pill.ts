// Which confirmation may go in the pill, which leaves after a few seconds and cannot be selected: a short one with nothing
// to copy. A link, a code, a key or any long unbroken string stays on the page.
export const PILL_MAX = 110;
const COPIED = /https?:|\b(code|key|link|token|password|secret)\b|\S{24,}/i;
export const fitsPill = (text: string): boolean => text.length <= PILL_MAX && !COPIED.test(text);
