import { call } from '@/lib/db/repo';
import { requireOwner } from '@/lib/server/session';
import { callBusiness } from '@/lib/server/bizclient';
import { paymentLine, type PayPage } from '@/lib/ui/payment-line';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { Act } from '@/components/Act';
import { Badge, Biz, Card, Kv, More, PageHead, ago, when } from '@/components/ui';

export const metadata = { title: 'Businesses' };
type B = { slug: string; name: string; status: string; contract: string; internal_url: string; public_url: string; sso_redirect: string; customer_login: boolean; customer_redirect: string; sort: number;
  sync: Record<string, { last_ok_at: string | null; fail_count: number; last_error: string | null }>; last_backup: string | null; last_restore_test: string | null;
  urgent_alerts: number; keys: Array<{ key_id: string; direction: string; created_at: string; retired_at: string | null }>; roles: number; members: number };
type Health = { ok: boolean; version: string; schema: number; db_schema: number; contract: string };
const fields = (b?: B) => [
  { name: 'slug', label: 'Slug (3 to 12 letters)', required: true, value: b?.slug }, { name: 'name', label: 'Name', required: true, value: b?.name },
  { name: 'internal_url', label: 'Internal address', required: true, value: b?.internal_url ?? 'http://<slug>-web:3000' },
  { name: 'public_url', label: 'Public address', required: true, value: b?.public_url ?? 'https://' },
  { name: 'sso_redirect', label: 'Sign-in return address', required: true, value: b?.sso_redirect ?? 'https://<domain>/staff/sso/callback' },
  { name: 'status', label: 'Status', type: 'select' as const, required: true, value: b?.status ?? 'setup', options: [['setup', 'Setup'], ['live', 'Live'], ['paused', 'Paused']] as Array<[string, string]> },
  { name: 'sort', label: 'Order', type: 'number' as const, value: b?.sort ?? 100 }
];

// Businesses (owner only, 6.6 and 11): status, contract, schema marker against database, sync, last backup and restore
// test, urgent alerts, the daily check of the pay pages (0045), keys and their rotation.
export default async function Businesses() {
  const s = await requireOwner('/businesses');
  const [list, pay, settings] = await Promise.all([call<B[]>('portal_businesses', s.staff_id), call<PayPage[]>('payment_pages_view', s.staff_id), call<Record<string, { on?: boolean } | undefined>>('settings')]);
  const customers = settings['customer.login']?.on === true;
  const failing = new Map((await call<Array<{ business: string; failing: Array<{ job: string; at: string }> }>>('brand_health', s.staff_id)).map((x) => [x.business, x.failing]));
  const health = await Promise.all(list.map((b) => callBusiness<Health>(b.slug, 'GET', '/health', { timeoutMs: 2000 })));
  return (
    <>
      <PageHead title="Businesses" purpose={`Each business as the hub sees it now. The hub itself is on database version ${SCHEMA_MARKER}.`}>
        <Act action="business.save" label="Add a business" variant="primary" fields={fields()} done="Saved." />
        <Act action="customer.switch" payload={{ on: !customers }} label={customers ? 'Switch off the customer login' : 'Switch on the customer login'} confirm={customers ? 'Customers can no longer use their Almash login on any business. Each business keeps its own sign-in.' : 'Customers can use one Almash login on every business where it is switched on below.'} done="Saved." />
      </PageHead>
      <div className="h-grid">
        {list.map((b, i) => {
          const h = health[i]!, pages = pay.filter((p) => p.business === b.slug);
          return (
            <Card key={b.slug} id={`b-${b.slug}`} title={<Biz slug={b.slug} name={b.name} />} aside={<span className="row"><Badge s={b.status} />{b.urgent_alerts > 0 && <Badge s="urgent">{`${b.urgent_alerts} urgent`}</Badge>}</span>} tone={!h.ok ? 'warn' : undefined}>
              <Kv rows={[
                ['Site', h.ok ? `answering${h.data.schema < h.data.db_schema ? ', waiting for its deploy' : ''}` : h.message],
                ['Last sync', b.sync.changes?.last_ok_at ? `${ago(b.sync.changes.last_ok_at)} ago` : 'never'],
                ['Last backup', b.last_backup ? when(b.last_backup) : 'none recorded'],
                [pages.length > 1 ? 'Payment pages' : 'Payment page', paymentLine(pages, b.status === 'live')],
                ['Failing', [...(failing.get(b.slug) ?? []).map((f) => `${f.job} (${ago(f.at)} ago)`)].join(', ') || null],
                ['Left out', Object.values(b.sync).filter((v) => !v.fail_count && v.last_error).map((v) => v.last_error).join('; ') || null]
              ]} />
              <More label="Technical details"><Kv rows={[
                ['Version', h.ok ? `${h.data.version}, schema ${h.data.schema}, database ${h.data.db_schema}` : 'unknown'],
                ['Contract', b.contract], ['Public', b.public_url],
                ['Sync', Object.entries(b.sync).map(([k, v]) => `${k} ${v.last_ok_at ? `${ago(v.last_ok_at)} ago` : 'never'}${v.fail_count ? ` (${v.fail_count} failures)` : ''}`).join(', ') || 'never'],
                ['Last restore test', b.last_restore_test ? when(b.last_restore_test) : 'none recorded'],
                ['Roles, members', `${b.roles}, ${b.members}`],
                ['Customer login', `${!b.customer_login ? 'off' : customers ? 'on' : 'on here, but switched off for the whole hub'}, returns to ${b.customer_redirect}`],
                ['Keys', b.keys.map((k) => `${k.key_id} (${k.direction === 'hub_to_biz' ? 'hub to business' : 'business to hub'}, ${when(k.created_at, false)}${k.retired_at ? ', retiring' : ''})`).join('; ') || 'none']
              ]} /></More>
              <div className="row h-after">
                {pages.filter((p) => p.result === 'changed').map((p) => <Act key={p.path} action="payment.accept" payload={{ business: b.slug, path: p.path, causes: p.causes }} label={`Accept the change on ${p.path.split('/').slice(0, 2).join('/')}`}
                  confirm={`Accept this only when a release or a setting of ours explains it: ${p.causes.join('; ')}. From now on it is what the check expects. If nothing explains it, treat it as an attack and stop card payments first.`} done="Accepted." />)}
                <Act action="business.save" label="Edit" submitLabel="Save" fields={fields(b)} done="Saved." />
                <Act action="business.key" payload={{ business: b.slug, direction: 'hub_to_biz' }} label="New hub key" confirm="Make a new hub-to-business key? The old one keeps working for 24 hours." done="Made." />
                <Act action="business.key" payload={{ business: b.slug, direction: 'biz_to_hub' }} label="New business key" confirm="Make a new business-to-hub key? The old one keeps working for 24 hours." done="Made." />
                <Act action="customer.switch" payload={{ business: b.slug, on: !b.customer_login }} label={b.customer_login ? 'Customer login off' : 'Customer login on'} confirm={b.customer_login ? `Customers can no longer open ${b.name} with their Almash login. Its own sign-in stays.` : `Switch this on only after ${b.name} is live with the return address above (docs/kit/customer-login.md).`} done="Saved." />
              </div>
            </Card>);
        })}
      </div>
    </>
  );
}
