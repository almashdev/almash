import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { Act } from './Act';

type View = { id: string; path: string; name: string; query: string };
const asQuery = (sp: Record<string, string | undefined>) => Object.entries(sp).filter(([k, v]) => v && k !== 'q' && k !== 'before').map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).sort().join('&');

/** This person's own saved filters for one list, and a button to keep the ones on screen. Filters only: a word search is
 *  never saved, because it can hold a customer's name. */
export async function SavedViews({ staff, path, sp }: { staff: string; path: string; sp: Record<string, string | undefined> }) {
  const mine = (await call<View[]>('views_mine', staff)).filter((v) => v.path === path);
  const now = asQuery(sp);
  const on = mine.find((v) => v.query === now);
  if (!mine.length && !now) return null;
  return (
    <div className="h-views row" data-testid="saved-views">
      {mine.length > 0 && <nav className="h-filters" aria-label="Your saved views">{mine.map((v) => <Link key={v.id} href={`${path}?${v.query}`} prefetch={false} aria-current={v === on ? 'page' : undefined}>{v.name}</Link>)}</nav>}
      {on ? <Act action="view.drop" payload={{ id: on.id }} label="Remove this view" confirm={`Remove the saved view "${on.name}"?`} />
        : now && <Act action="view.save" payload={{ path, query: now }} label="Save these filters" fields={[{ name: 'name', label: 'Name', required: true, placeholder: 'My open leads' }]} submitLabel="Save" />}
    </div>
  );
}
