'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Nav({ items }: { items: Array<[string, string]> }) {
  const path = usePathname();
  return (
    <nav className="h-nav" aria-label="Portal">
      {items.map(([href, text]) => <Link key={href} href={href} prefetch={false} aria-current={path === href || path.startsWith(`${href}/`) ? 'page' : undefined}>{text}</Link>)}
    </nav>
  );
}
