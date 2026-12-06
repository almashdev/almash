'use client';
import { usePathname } from 'next/navigation';
import Link from '../ui/Link.tsx';
import type { MenuItem } from './types.ts';

// A link with a filter or anchor in it (?type=hat, /#quote) is never the page you are on: only the path-only links mark current.
const here = (href: string, path: string | null) => !/[?#]/.test(href) && !!path && href === path;
const within = (it: MenuItem, path: string | null) => here(it.href, path) || !!it.children?.some((c) => here(c.href, path));

/**
 * REQ-083: the public menu. variant "bar" is the desktop row (groups open on hover and keyboard focus, no script);
 * variant "stack" is the phone panel (groups open as lists, hints show). Style with the --sm-* variables in site-menu.css.
 */
export function SiteMenu({ items, variant = 'bar', onNavigate, label = 'Main' }: { items: MenuItem[]; variant?: 'bar' | 'stack'; onNavigate?: () => void; label?: string }) {
  const path = usePathname();
  const link = (it: MenuItem, cls = 'sm__link') => (
    <Link href={it.href} className={cls} aria-current={here(it.href, path) ? 'page' : undefined} onClick={onNavigate}>
      {it.label}{variant === 'stack' && it.hint ? <span className="sm__hint">{it.hint}</span> : null}
    </Link>
  );
  return (
    <nav className={`sm sm--${variant}`} aria-label={label}>
      <ul className="sm__list">
        {items.map((it) => it.children ? (
          <li key={it.href + it.label} className={`sm__item sm__group${within(it, path) ? ' is-on' : ''}`}>
            {variant === 'bar' ? (
              <>
                {link(it)}
                <ul className="sm__panel">{it.children.map((c) => <li key={c.href + c.label}>{link(c, 'sm__sub')}</li>)}</ul>
              </>
            ) : (
              <details open={within(it, path) || undefined}>
                <summary className="sm__link">{it.label}</summary>
                <ul className="sm__panel">
                  <li>{link({ ...it, label: it.allLabel ?? `All ${it.label.toLowerCase()}`, hint: undefined }, 'sm__sub')}</li>
                  {it.children.filter((c) => c.href !== it.href).map((c) => <li key={c.href + c.label}>{link(c, 'sm__sub')}</li>)}
                </ul>
              </details>
            )}
          </li>
        ) : <li key={it.href + it.label} className="sm__item">{link(it)}</li>)}
      </ul>
    </nav>
  );
}
