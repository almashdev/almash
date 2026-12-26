import type { MenuItem } from './types.ts';

export type MenuRules = {
  /** Most top-level items (default 7: past that people stop reading the bar). */
  max?: number;
  /** Hrefs that must never appear (the supply side of CleanGuys, BuyBack and Zillions, REQ-082). */
  forbid?: RegExp[];
};

/** Returns what is wrong with a menu; an empty list means it passes. Brands run this in a unit test. */
export function validateMenu(items: MenuItem[], rules: MenuRules = {}): string[] {
  const max = rules.max ?? 7;
  const bad: string[] = [];
  if (items.length < 1) bad.push('menu is empty');
  if (items.length > max) bad.push(`${items.length} top-level items, most is ${max}: group the rest`);
  const seenHref = new Map<string, string>();
  const seenLabel = new Set<string>();
  const walk = (list: MenuItem[], depth: number, parent?: MenuItem) => {
    for (const it of list) {
      if (!/^\/($|[^/])/.test(it.href)) bad.push(`${it.label}: href must be a path on this site, got ${it.href}`);
      const key = it.href.replace(/\/$/, '') || '/';
      const prev = seenHref.get(key);
      // a group's own page may also be its first child (the phone list shows it as the first line)
      if (prev && parent?.href === it.href) { /* allowed */ } else if (prev) bad.push(`${it.label}: ${it.href} already used by ${prev}`);
      else seenHref.set(key, it.label);
      const lab = it.label.trim().toLowerCase();
      if (seenLabel.has(lab)) bad.push(`${it.label}: label used twice`);
      seenLabel.add(lab);
      for (const re of rules.forbid ?? []) if (re.test(it.href) || re.test(it.label)) bad.push(`${it.label}: ${it.href} is forbidden here (${re})`);
      if (it.children) {
        if (!it.allLabel && it.children.some((c) => c.href === it.href)) bad.push(`${it.label}: set allLabel when a child repeats the group page`);
        if (depth >= 1) bad.push(`${it.label}: menus go two levels deep at most`);
        if (it.children.length < 2) bad.push(`${it.label}: a group needs two or more items`);
        walk(it.children, depth + 1, it);
      }
    }
  };
  walk(items, 0);
  return bad;
}
