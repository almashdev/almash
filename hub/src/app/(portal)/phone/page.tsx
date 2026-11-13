import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { CallView } from '@/components/CallView';
import { Badge, Card, Filters, PageHead, Table, Tabs, when, type Col } from '@/components/ui';
import type { Me } from '../layout';

export const metadata = { title: 'Phone' };
type Ev = { id: string; channel: string; direction: string; status: string; at: string; duration_s: number | null; text_length: number | null; other_e164: string;
  brand: string | null; brand_name: string | null; brand_source: string | null; caller_name: string | null; handled: boolean; notes: number };
type Line = { id: string; e164: string; label: string; brands: Array<{ business: string; menu_digit: number | null }> };

// Phone (0007): one shared number for every brand. Calls, texts and voicemails split by brand, with "No brand yet" for
// the ones staff still have to place. A call opens the same panel as the incoming-call pop-up.
export default async function Phone({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/phone');
  const me = await call<Me>('portal_me', s.staff_id);
  const [rows, counts, lines] = await Promise.all([
    call<Ev[]>('comms_inbox', s.staff_id, sp.brand || null, ['call', 'text', 'voicemail'].includes(sp.channel ?? '') ? sp.channel! : null, null),
    call<Record<string, number>>('comms_counts', s.staff_id),
    call<Line[]>('comms_lines', s.staff_id)
  ]);
  const onLine = new Set(lines.flatMap((l) => l.brands.map((b) => b.business)));
  const brands = me.businesses.filter((b) => onLine.has(b.slug));
  const q = (o: Record<string, string>) => `/phone?${new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as Array<[string, string]>)}`;
  const cols: Array<Col<Ev>> = [
    { key: 'at', label: 'When', render: (e) => <Link href={q({ id: e.id })}>{when(e.at)}</Link> },
    { key: 'brand_name', label: 'Brand', render: (e) => (e.brand_name ?? <Badge s="warn">No brand yet</Badge>) },
    { key: 'caller_name', label: 'Who', render: (e) => <>{e.caller_name ?? <span className="mono">{e.other_e164}</span>}</> },
    { key: 'channel', label: 'What', render: (e) => `${e.channel} ${e.direction === 'in' ? 'in' : 'out'}${e.duration_s ? `, ${Math.round(e.duration_s / 60)} min` : ''}${e.text_length ? `, ${e.text_length} characters` : ''}` },
    { key: 'status', label: 'Status', render: (e) => <Badge s={['missed', 'voicemail'].includes(e.status) && !e.handled ? 'warn' : 'info'}>{e.status}</Badge> },
    { key: 'notes', label: 'Notes', num: true }
  ];
  const tab = sp.brand ?? '';
  return (
    <>
      <PageHead title="Phone" purpose={lines.length ? `${lines.map((l) => `${l.label} ${l.e164}`).join(', ')}: shared by every brand. Each call, text and note belongs to one brand.` : 'No phone line is set up yet.'} />
      <Tabs current={tab ? `/phone?brand=${tab}` : '/phone'} label="Brands" items={[
        ['/phone', 'All brands'], ...brands.map((b) => [`/phone?brand=${b.slug}`, b.name, counts[b.slug]] as [string, string, number?]), ['/phone?brand=none', 'No brand yet', counts.none]
      ]} />
      <Filters base="/phone" name="channel" value={sp.channel ?? ''} sp={sp} options={[['', 'Everything'], ['call', 'Calls'], ['text', 'Texts'], ['voicemail', 'Voicemail']]} />
      {sp.id && /^[0-9a-f-]{36}$/.test(sp.id) && <Card title="Call"><CallView id={sp.id} /></Card>}
      <Table cols={cols} rows={rows} sort={false} empty="No calls or texts." testId="phone" />
      {me.is_owner && (
        <Card title="Line and menu">
          {lines.map((l) => <p key={l.id} className="small">{l.label} {l.e164}: {l.brands.map((b) => `${b.menu_digit ?? '-'} ${me.businesses.find((x) => x.slug === b.business)?.name ?? b.business}`).join(', ')}</p>)}
          <Act action="line.save" label={lines.length ? 'Change the line' : 'Set up the line'} fields={[
            { name: 'id', label: 'Line id', value: lines[0]?.id ?? 'main', required: true },
            { name: 'e164', label: 'Number (+1...)', type: 'tel', value: lines[0]?.e164 ?? '', required: true },
            { name: 'label', label: 'Name', value: lines[0]?.label ?? 'Almash main line', required: true },
            { name: 'brands', label: 'Brands with their menu key, e.g. cleanguys:1, zillions:2', type: 'list', value: lines[0]?.brands.map((b) => (b.menu_digit === null ? b.business : `${b.business}:${b.menu_digit}`)) ?? [], required: true }
          ]} done="Saved." />
        </Card>
      )}
      {brands.filter((b) => b.is_admin).length > 0 && (
        <Card title="What to say, per brand">
          <p className="small muted">The greeting and lines shown in the call pop-up when a call is for that brand.</p>
          <div className="row">{brands.filter((b) => b.is_admin).map((b) => (
            <Act key={b.slug} action="script.save" payload={{ business: b.slug }} label={`${b.name} script`} fields={[
              { name: 'greeting', label: 'Greeting', required: true, placeholder: `Thanks for calling ${b.name}, this is ...` },
              { name: 'lines', label: 'Things to say or ask, separated by commas', type: 'list' }
            ]} done="Saved." />))}
          </div>
        </Card>
      )}
    </>
  );
}
