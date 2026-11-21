import type { ReactNode } from 'react';
import { requireOwner } from '@/lib/server/session';

// The owner's pages (staff, businesses, cards, audit): the owner check runs here with no loading skeleton above it, so
// anyone else gets a real 307 to Today, never a streamed 200 meta refresh (docs/almash-port/design-rules-reels.md,
// HTTP status). Each page still checks for itself.
export default async function OwnerLayout({ children }: { children: ReactNode }) {
  await requireOwner();
  return children;
}
