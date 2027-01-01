import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { CopyText } from '@/components/CopyText';
import { FOUND_QUESTIONS } from '@/content/found-questions';
import { GROWTH_POSTS, type GrowthPost } from '@/content/growth-posts';
import { Badge, Card, Filters, More, PageHead, Table, Tabs, type Col } from '@/components/ui';
import { isoDay } from '../../../../../../packages/kit/src/time/clock.ts';

export const metadata = { title: 'Growth' };
type Person = { id: string; name: string };
type Biz = { slug: string; name: string; public_url: string; live: boolean; is_admin: boolean; operators: Person[]; team: Person[] | null };
type Target = { id: string; business: string; business_name: string; name: string; kind: 'profile' | 'directory' | 'backlink' | 'post'; url: string | null; steps: string; needs_owner: boolean; status: 'todo' | 'live' | 'declined'; live_url: string | null; seen_on: string | null; monthly: boolean; check: 'same' | 'gone' | 'no_link' | 'unreadable' | null };
type PostState = { business: string; code: string; status: 'posted' | 'skipped'; url: string | null };
type Month = { business: string; business_name: string; month: string; made: number; lost: number; live: number | null; sites: number | null };
type Post = GrowthPost & { business_name: string; public_url: string; open: boolean; state?: PostState };
type Promo = { id: string; business: string; business_name: string; is_admin: boolean; name: string; on_date: string; starts_on: string | null; ends_on: string | null; offer: string | null; channels: string | null;
  status: 'open' | 'proposed' | 'planned' | 'live' | 'ended' | 'skipped' | 'missed' };
type Week = { business: string; business_name: string; week_of: string; open: number; owner: number; live: number; links: Array<{ name: string; url: string }> };
type Engine = 'chatgpt' | 'gemini' | 'claude';
type Found = { business: string; business_name: string; week_of: string; addresses: number | null; faults: string[]; named: Partial<Record<Engine, number[]>> | null };
type Offer = { business: string; business_name: string; offered: number; sent_on: string | null; done: boolean; error: string | null };
type View = { found: Found[]; offers: Offer[]; is_owner: boolean; businesses: Biz[]; targets: Target[]; promos: Promo[]; no_date: string[]; weeks: Week[]; posts: PostState[]; months: Month[] };

const ENGINE: Record<Engine, string> = { chatgpt: 'ChatGPT', gemini: 'Gemini', claude: 'Claude' };
const KIND = { profile: 'Profile', directory: 'Directory', backlink: 'Link to ask for', post: 'Our post' };
const PROMO: Record<Promo['status'], [string, string]> = { open: ['open', 'To plan'], proposed: ['warn', 'Waiting for an admin'], planned: ['info', 'Planned'], live: ['live', 'On now'], ended: ['done', 'Ended'], skipped: ['declined', 'Skipped'], missed: ['declined', 'Not run'] };
const day = (d: string) => new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const out = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;

// Growth (0030, REQ-047): for each business its listings and links, its promo calendar and the weekly log. The owner, the
// business's admins and its growth operator open it. Nothing is posted or sent from here: people do the step and record it.
export default async function Growth({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/growth');
  const v = await call<View>('growth_view', s.staff_id);
  if (!v.businesses.length) return <PageHead title="Growth" purpose="Each business's admins and its growth operator work here." />;
  const view = sp.view === 'promos' || sp.view === 'posts' || sp.view === 'log' || sp.view === 'found' || sp.view === 'people' ? sp.view : 'sites';
  const mine = <T extends { business: string }>(rows: T[]) => rows.filter((r) => !sp.business || r.business === sp.business);
  const href = (x: string) => { const q = new URLSearchParams({ ...(x === 'sites' ? {} : { view: x }), ...(sp.business ? { business: sp.business } : {}) }).toString(); return q ? `/growth?${q}` : '/growth'; };
  const business = { name: 'business', label: 'Business', type: 'select' as const, required: true, value: sp.business ?? v.businesses[0]!.slug, options: v.businesses.map((b) => [b.slug, b.name] as [string, string]) };
  const today = isoDay();
  const targets = mine(v.targets), promos = mine(v.promos);

  const sites: Array<Col<Target>> = [
    { key: 'name', label: 'Site', className: 'h-cardtitle', render: (t) => <>{t.url ? out(t.url, t.name) : t.name}<div className="small muted">{t.business_name}, {KIND[t.kind].toLowerCase()}</div></> },
    { key: 'steps', label: 'Steps', render: (t) => <More label="How to do it"><span className="small">{t.steps}</span></More> },
    { key: 'status', label: 'Status', render: (t) => t.status === 'live' ? <>{t.check === 'gone' || t.check === 'no_link' ? <Badge s="urgent">{t.check === 'gone' ? 'Page gone' : 'Link lost'}</Badge> : <Badge s="live" />}
      {t.live_url && <div className="small">{out(t.live_url, 'Open the page')}{t.seen_on && !t.monthly ? <span className="muted">, last seen {day(t.seen_on)}</span> : null}</div>}</>
      : t.status === 'declined' ? <Badge s="declined" /> : <Badge s={t.needs_owner ? 'warn' : 'open'}>{t.needs_owner ? 'Needs the owner' : 'To do'}</Badge> },
    { key: 'id', label: '', render: (t) => <Act action="growth.target" payload={{ id: t.id }} label="Record" title={`Record: ${t.name}`} fields={[
      { name: 'outcome', label: 'What happened', type: 'select', required: true, value: 'live', options: [['live', 'It is live'], ['not_live', 'Not live yet'], ['needs_owner', 'Needs the owner'], ['declined', 'They said no']] },
      { name: 'live_url', label: 'Address of the live page', hint: 'Starts with https://', value: t.live_url }, { name: 'note', label: 'Note', type: 'textarea' }]} done="Recorded." /> }
  ];
  const calendar: Array<Col<Promo>> = [
    { key: 'on_date', label: 'Day', render: (p) => day(p.on_date) },
    { key: 'name', label: 'Promo', className: 'h-cardtitle', render: (p) => <>{p.name}<div className="small muted">{p.business_name}</div></> },
    { key: 'offer', label: 'Offer', render: (p) => p.offer ? <>{p.offer}<div className="small muted">{day(p.starts_on!)} to {day(p.ends_on!)}{p.channels ? `, ${p.channels}` : ''}</div></> : <span className="muted">Not set</span> },
    { key: 'status', label: 'Status', render: (p) => <Badge s={PROMO[p.status][0]}>{PROMO[p.status][1]}</Badge> },
    { key: 'id', label: '', render: (p) => <span className="row">
      {p.status === 'proposed' && p.is_admin && <Act action="growth.promo" payload={{ id: p.id, do: 'approve' }} label="Approve" variant="primary" confirm={`Approve "${p.offer}" for ${p.business_name}?`} done="Approved." />}
      {p.status === 'planned' && <Act action="growth.promo" payload={{ id: p.id, do: 'start' }} label="It is on" confirm={`Is the ${p.name} offer switched on in the ${p.business_name} portal?`} done="Marked as on." />}
      {['open', 'proposed', 'planned'].includes(p.status) && <>
        <Act action="growth.promo" payload={{ id: p.id, do: 'plan' }} label={p.status === 'open' ? 'Plan' : 'Change'} title={`${p.name}, ${p.business_name}`} fields={[
          { name: 'offer', label: 'The offer', required: true, value: p.offer, placeholder: '10% off every order', hint: p.is_admin ? undefined : 'An admin approves it before it runs.' },
          { name: 'starts_on', label: 'First day', type: 'date', required: true, value: p.starts_on ?? p.on_date }, { name: 'ends_on', label: 'Last day', type: 'date', required: true, value: p.ends_on ?? p.on_date },
          { name: 'channels', label: 'Where it is announced', placeholder: 'Email, Instagram, home page', value: p.channels }]} done="Saved." />
        <Act action="growth.promo" payload={{ id: p.id, do: 'skip' }} label="Skip" confirm={`Skip ${p.name} for ${p.business_name}?`} done="Skipped." /></>}
      {p.status === 'skipped' && p.on_date >= today && <Act action="growth.promo" payload={{ id: p.id, do: 'reopen' }} label="Put back" done="Back on the calendar." />}</span> }
  ];
  const posts: Post[] = v.businesses.flatMap((b) => GROWTH_POSTS.filter((p) => p.business === b.slug).map((p) => ({ ...p, business_name: b.name, public_url: b.public_url, open: b.live, state: v.posts.find((x) => x.business === p.business && x.code === p.code) })));
  const ready: Array<Col<Post>> = [
    { key: 'question', label: 'Question', className: 'h-cardtitle', render: (p) => <>{p.question}<div className="small muted">{p.business_name}, {p.kind === 'article' ? 'LinkedIn article' : 'Reddit or Quora answer'}</div></> },
    { key: 'body', label: 'Words', render: (p) => <More label="Read and copy"><CopyText title={p.kind === 'article' ? p.question : undefined} text={p.body.replaceAll('{site}', p.public_url)} /></More> },
    { key: 'state', label: 'Status', render: (p) => p.state?.status === 'posted' ? <><Badge s="live">Published</Badge>{p.state.url && <div className="small">{out(p.state.url, 'Open the page')}</div>}</>
      : p.state ? <Badge s="declined">Skipped</Badge> : p.open ? <Badge s="open">Ready</Badge> : <Badge s="setup">Waits for the site</Badge> },
    { key: 'code', label: '', render: (p) => p.state?.status === 'posted' ? null : p.state ? <Act action="growth.post" payload={{ business: p.business, code: p.code, undo: true }} label="Put back" done="Back on the list." />
      : <span className="row">{p.open && <Act action="growth.post" payload={{ business: p.business, code: p.code }} label="I published it" title={`Published: ${p.question}`} fields={[{ name: 'url', label: 'Address of the post', required: true, hint: 'Starts with https://' }]} done="Recorded." />}
        <Act action="growth.post" payload={{ business: p.business, code: p.code, skip: true }} label="Skip" confirm="Skip this post?" done="Skipped." /></span> }
  ];
  const months: Array<Col<Month>> = [
    { key: 'month', label: 'Month', render: (m) => new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m.month}T00:00:00Z`)) }, { key: 'business_name', label: 'Business' },
    { key: 'made', label: 'Made', num: true }, { key: 'lost', label: 'Lost', num: true }, { key: 'live', label: 'Live now', num: true, render: (m) => m.live ?? '' }, { key: 'sites', label: 'Sites that link to us', num: true, render: (m) => m.sites ?? '' }
  ];
  const log: Array<Col<Week>> = [
    { key: 'week_of', label: 'Week of', render: (w) => day(w.week_of) }, { key: 'business_name', label: 'Business' },
    { key: 'links', label: 'Made that week', render: (w) => w.links.length ? w.links.map((l, i) => <div key={l.url + i}>{out(l.url, l.name)}</div>) : 'None' },
    { key: 'live', label: 'Live at the start', num: true }, { key: 'open', label: 'To do', num: true }, { key: 'owner', label: 'Need the owner', num: true }
  ];
  const named = (e: Engine): Col<Found> => ({ key: e, label: ENGINE[e], num: true, render: (f) => { const n = f.named?.[e]; return n ? <>{n.length} of 10{n.length ? <div className="small muted">Question {n.join(', ')}</div> : null}</> : <span className="muted">Not asked</span>; } });
  const found: Array<Col<Found>> = [
    { key: 'week_of', label: 'Week of', render: (f) => day(f.week_of) }, { key: 'business_name', label: 'Business' },
    { key: 'faults', label: 'Our site, read as a search engine', render: (f) => f.addresses === null ? <span className="muted">Not read</span> : f.faults.length ? <><Badge s="urgent">Fault</Badge>{f.faults.map((x) => <div className="small" key={x}>{x}</div>)}</> : <Badge s="live">Good</Badge> },
    { key: 'addresses', label: 'In the sitemaps', num: true, render: (f) => f.addresses?.toLocaleString('en-CA') ?? '' }, named('chatgpt'), named('gemini'), named('claude')
  ];
  const offers: Array<Col<Offer>> = [
    { key: 'business_name', label: 'Business' }, { key: 'offered', label: 'Pages told so far', num: true, render: (o) => o.offered.toLocaleString('en-CA') },
    { key: 'sent_on', label: 'Last send', render: (o) => o.sent_on ? day(o.sent_on) : 'None yet' },
    { key: 'error', label: 'State', render: (o) => o.error ? <><Badge s="urgent">Tries again tomorrow</Badge><div className="small">{o.error}</div></> : <Badge s={o.done ? 'live' : 'info'}>{o.done ? 'Every page told' : 'More each day'}</Badge> }
  ];
  return (
    <>
      <PageHead title="Growth" purpose="Listings, links and promos for each business.">
        {view === 'sites' && <Act key={`site-${sp.business ?? ''}`} action="growth.target" label="Add a site" variant="primary" fields={[business, { name: 'name', label: 'Site or business', required: true },
          { name: 'kind', label: 'Kind', type: 'select', required: true, value: 'backlink', options: Object.entries(KIND).filter(([k]) => k !== 'post') as Array<[string, string]> },
          { name: 'url', label: 'Where to do it', hint: 'Starts with https://' }, { name: 'steps', label: 'Steps', type: 'textarea', required: true }, { name: 'needs_owner', label: 'Needs the owner\'s own sign-in', type: 'bool' }]} done="Added." />}
        {view === 'found' && <Act key={`found-${sp.business ?? ''}`} action="growth.found" label="Record the questions" variant="primary" fields={[{ ...business, options: business.options.filter(([b]) => FOUND_QUESTIONS[b]) }, { name: 'engine', label: 'Who was asked', type: 'select', required: true, value: 'chatgpt', options: Object.entries(ENGINE) as Array<[string, string]> },
          { name: 'day', label: 'Day', type: 'date', required: true, value: today }, { name: 'named', label: 'Questions that named us', placeholder: '2, 7', hint: 'Their numbers. Leave it empty when none did.' }]} done="Recorded." />}
        {view === 'promos' && <Act key={`promo-${sp.business ?? ''}`} action="growth.promo" label="Add a promo" variant="primary" fields={[business, { name: 'name', label: 'Sale or event', required: true }, { name: 'on_date', label: 'Day', type: 'date', required: true }]} done="Added." />}
      </PageHead>
      <Tabs current={href(view)} label="Growth" items={[[href('sites'), 'Listings and links', targets.filter((t) => t.status === 'todo').length], [href('promos'), 'Promos', promos.filter((p) => p.status === 'proposed').length], [href('posts'), 'Posts', mine(posts).filter((p) => p.open && !p.state).length], [href('found'), 'Found online', mine(v.found).filter((f, i, all) => f.faults.length && all.findIndex((x) => x.business === f.business && x.addresses !== null) === i).length], [href('log'), 'Log'], ...(v.is_owner ? [[href('people'), 'Growth operators'] as [string, string]] : [])]} />
      {v.businesses.length > 1 && view !== 'people' && <Filters base="/growth" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...v.businesses.map((b) => [b.slug, b.name] as [string, string])]} />}
      {view === 'sites' && <Table cols={sites} rows={targets} rowKey={(t) => t.id} caption="Listings and links" empty="The list fills at 9:00 each morning." testId="growth-sites" sort={false} />}
      {view === 'promos' && <>
        <Table cols={calendar} rows={promos} rowKey={(p) => p.id} caption="Promo calendar" empty="No promo in the next four months." testId="growth-promos" sort={false} />
        {v.no_date.length > 0 && <p className="small muted">No date yet, add them by hand: {v.no_date.join(', ')}.</p>}</>}
      {view === 'posts' && <Table cols={ready} rows={mine(posts)} rowKey={(p) => `${p.business}-${p.code}`} caption="Ready posts" empty="No ready post for this business." testId="growth-posts" sort={false} />}
      {view === 'found' && <>
        <Table cols={found} rows={mine(v.found)} rowKey={(f) => `${f.business}-${f.week_of}`} caption="Found online, by week" empty="The first read shows within the hour." testId="growth-found" sort={false} />
        <Table cols={offers} rows={mine(v.offers)} rowKey={(o) => o.business} caption="Pages told to Bing" empty="The first send is within minutes of the site opening." testId="growth-offers" sort={false} />
        {v.businesses.filter((b) => FOUND_QUESTIONS[b.slug] && (!sp.business || b.slug === sp.business)).map((b) => (
          <Card key={b.slug} title={`The ten questions for ${b.name}`}>
            <p className="small muted">Ask each one in ChatGPT, Gemini and Claude once a week, in these words, then record which ones named {b.name}.</p>
            <CopyText text={`Answer each question on its own in one or two sentences, with web search, and name the companies you would call or use.\n${FOUND_QUESTIONS[b.slug]!.map((q, i) => `${i + 1}. ${q}`).join('\n')}`} />
          </Card>))}</>}
      {view === 'log' && <Table cols={months} rows={mine(v.months)} rowKey={(m) => `${m.business}-${m.month}`} caption="Links by month" empty="No link yet." testId="growth-months" sort={false} />}
      {view === 'log' && <Table cols={log} rows={mine(v.weeks)} rowKey={(w) => `${w.business}-${w.week_of}`} caption="Weekly log" empty="The first week shows after 9:00 tomorrow." testId="growth-log" sort={false} />}
      {view === 'people' && v.is_owner && v.businesses.map((b) => {
        const free = (b.team ?? []).filter((p) => !b.operators.some((o) => o.id === p.id));
        return (
          <Card key={b.slug} title={b.name} aside={free.length > 0 ? <Act action="growth.operator" payload={{ business: b.slug, on: true }} label="Choose" title={`Growth operator, ${b.name}`} fields={[{ name: 'staff', label: 'Person', type: 'select', required: true, value: free[0]!.id, options: free.map((p) => [p.id, p.name]) }]} done="Saved." /> : undefined}>
            {b.operators.length ? <ul className="h-list">{b.operators.map((o) => <li key={o.id}><span>{o.name}</span><Act action="growth.operator" payload={{ business: b.slug, staff: o.id, on: false }} label="Remove" confirm={`Remove ${o.name} from growth at ${b.name}?`} done="Removed." /></li>)}</ul>
              : <p className="small muted">{free.length ? 'Nobody yet: its admins do this work.' : 'Nobody works here yet. Give a person a role on the Staff page first.'}</p>}
          </Card>);
      })}
    </>
  );
}
