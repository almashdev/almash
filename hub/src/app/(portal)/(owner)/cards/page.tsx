import { call } from '@/lib/db/repo';
import { requireOwner } from '@/lib/server/session';
import { fetchCard, type CardRow } from '@/lib/server/cards';
import { Act } from '@/components/Act';
import { Card, Kv, PageHead, when } from '@/components/ui';

export const metadata = { title: 'Business cards' };
export const dynamic = 'force-dynamic';

// Business cards (owner only): one small card per brand, read now. A business on the hub contract answers the signed
// summary call. PiggyBank and CarmaCars are separate companies, not part of Almash's shared infrastructure: the hub reaches
// each only through a scoped, read-only key that is typed once, kept sealed and never shown again.
export default async function Cards() {
  const s = await requireOwner('/cards');
  const rows = await call<CardRow[]>('card_list', s.staff_id);
  const cards = await Promise.all(rows.map((r) => fetchCard(r)));
  const fields = (r: CardRow) => [
    { name: 'slug', label: 'Slug', required: true, value: r.slug }, { name: 'name', label: 'Name', required: true, value: r.name },
    { name: 'mode', label: 'How the card is read', type: 'select' as const, required: true, value: r.mode, options: [['contract', 'Signed hub call'], ['bearer', 'Read-only key']] as Array<[string, string]> },
    { name: 'summary_url', label: 'Card address (https, read-only key only)', value: r.summary_url ?? '' },
    { name: 'key', label: 'Read-only key (typed once, kept sealed, never shown again)', hint: 'Leave blank to keep the key that is set.' }
  ];
  return (
    <>
      <PageHead title="Business cards" purpose="Each brand's numbers as it reports them now. Read-only: nothing here changes a business." />
      <div className="h-grid">
        {rows.map((r, i) => {
          const c = cards[i]!;
          return (
            <Card key={r.slug} id={`k-${r.slug}`} title={r.name} tone={c.ok ? undefined : 'warn'}>
              {c.ok ? <Kv rows={[...(c.asOf ? [['As of', when(c.asOf)] as [string, string]] : []), ...c.rows]} /> : <p className="hint">{c.message}</p>}
              <p className="hint">{r.mode === 'bearer' ? `Read with a read-only key: ${r.has_key ? `set ${r.key_set_at ? when(r.key_set_at, false) : ''}` : 'not set yet'}.` : 'Read with the hub-signed call.'}</p>
              <div className="row h-after"><Act action="card.save" label="Edit" submitLabel="Save" fields={fields(r)} done="Saved." /></div>
            </Card>);
        })}
      </div>
      <div className="row h-after"><Act action="card.save" label="Add a brand" fields={fields({ slug: '', name: '', mode: 'bearer', summary_url: null, has_key: false, key_set_at: null })} done="Saved." /></div>
    </>
  );
}
