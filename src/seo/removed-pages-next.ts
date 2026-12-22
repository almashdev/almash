import { permanentRedirect } from 'next/navigation';
import { retiredPath } from './removed-pages.ts';

/** In a page or layout: when a place segment of `path` is a retired place, send the visitor to the same page on the nearest served place (a permanent redirect, REQ-101). Returns when nothing is retired. Call it before notFound(). */
export function redirectIfRetired(path: string, retired: (slug: string) => string | null): void {
  const to = retiredPath(path, retired);
  if (to) permanentRedirect(to);
}
