import { label, when } from '@/lib/when';
import { requireStaff, tryDoor } from '@/server/session';
import { saveSetting } from '../actions';

interface Setting { key: string; value: unknown; label: string; grp: string; updated_at: string }
const kindOf = (v: unknown) => (typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : Array.isArray(v) ? 'array' : 'string');

// Settings an Admin may change without a deploy. The database refuses anyone who is not an Admin and audits each change.
export default async function Settings({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const s = await requireStaff('/staff/settings');
  const [got, sp] = await Promise.all([tryDoor<Setting[]>(s, 'admin_read', 'settings'), searchParams]);
  if (!got.ok) return <><h1 className="h-2">Settings</h1><p className="msg">{got.message}</p></>;
  const rows = got.data;
  const groups = [...new Set(rows.map((r) => r.grp))];
  return (
    <>
      <h1 className="h-2">Settings</h1>
      {sp.problem ? <p className="msg" role="alert">{sp.problem}</p> : null}
      {groups.map((g) => (
        <section className="panel" key={g}>
          <h2>{label(g).replace(/^./, (c) => c.toUpperCase())}</h2>
          {rows.filter((r) => r.grp === g).map((r) => {
            const kind = kindOf(r.value);
            return (
              <form key={r.key} action={saveSetting} className="inline-form" style={{ marginBottom: 'var(--s-3)' }}>
                <input type="hidden" name="key" value={r.key} /><input type="hidden" name="kind" value={kind} />
                <label style={{ flex: '1 1 18rem' }}>{r.label}{' '}
                  {kind === 'boolean' ? <input type="checkbox" name="value" defaultChecked={r.value === true} />
                    : <input name="value" type={kind === 'number' ? 'number' : 'text'} defaultValue={kind === 'array' ? (r.value as string[]).join(', ') : String(r.value ?? '')} style={{ width: '100%' }} />}
                </label>
                <button className="btn-s btn-s--quiet" type="submit">Save</button>
                <span className="note">{when(r.updated_at)}</span>
              </form>
            );
          })}
        </section>
      ))}
    </>
  );
}
