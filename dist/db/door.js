import { clearSharedReads } from "./repo.js";
// The one door for staff (spec 3.4): `app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb)` sets the
// acting staff member, refuses without the second factor, checks the role and dispatches to an allow-listed function.
// The TypeScript side only calls it; the rules are in SQL (sql/door.sql.tmpl) and tested there.
export const DOOR_CALLS = ['admin_read', 'admin_do', 'staff_read', 'staff_do', 'ops_read', 'ops_do'];
const READS = new Set(['admin_read', 'staff_read', 'ops_read']);
export const isRead = (c) => READS.has(c);
export function createDoor(repo, o = {}) {
    const cached = o.cache?.(async (key) => {
        const a = JSON.parse(key);
        return repo.rpc('door', a, { schema: o.schema });
    });
    return async function door(user, call, name, params = {}) {
        if (!DOOR_CALLS.includes(call))
            throw new Error(`Unknown door call ${call}`);
        const args = { p_staff: user.id, p_aal: user.aal ?? '', p_call: call, p_name: name ?? '', p: params };
        if (cached && isRead(call))
            return (await cached(JSON.stringify(args)));
        const r = await repo.rpc('door', args, { schema: o.schema, context: { call, name } });
        // what the site shows from its shared reads is fresh right after a save
        if (!isRead(call))
            clearSharedReads();
        return r;
    };
}
/** Money actions are tagged; the business refuses them while the hub is unreachable and asks for a fresh second factor. */
export const MONEY_TAG = 'money';
