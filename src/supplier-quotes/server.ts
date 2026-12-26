import { randomUUID } from 'node:crypto';
import { bodyOf, jsonOf } from '../sign-docs/server.ts';
import { putChecked, type Store } from '../storage/s3.ts';

export interface SupplierQuotesConfig<S> {
  /** The business's staff door: 'staff_read' or 'staff_do', the name (sourcing_*), the fields. It passes them to app.sourcing_door. */
  door<T>(staff: S, kind: 'staff_read' | 'staff_do', name: string, p: Record<string, unknown>): Promise<T>;
  store(): Store | Promise<Store>;
  /** A sentence of the database a person may read. */
  isRefusal(e: unknown): boolean;
  crossSite(req: Request): boolean;
}
const MAX_MB = 10, HEAD = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' };
const DO = { item: 'sourcing_item_save', supplier: 'sourcing_supplier_save', quote: 'sourcing_quote_save', confirm: 'sourcing_quote_confirm', aside: 'sourcing_quote_aside' } as const;
const say = (status: number, message: string) => Response.json({ ok: false, message }, { status, headers: HEAD });
const TYPE: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };

/** One route, GET and POST /api/staff/supplier-quotes: ?file=<quote> gives its file; a POST saves ({what, ...} as JSON, or a form with `quote` and `file`). */
export function createSupplierQuotes<S>(c: SupplierQuotesConfig<S>) {
  return async function handle(req: Request, staff: S | null): Promise<Response> {
    if (!staff) return say(401, 'Your session ended. Sign in again.');
    if (req.method === 'GET') {
      const r = await c.door<{ key: string } | null>(staff, 'staff_read', 'sourcing_file', { id: new URL(req.url).searchParams.get('file') ?? '' }).catch(() => null);
      const f = r && (await (await c.store()).get(r.key).catch(() => null));
      if (!f) return say(404, 'That file was not found.');
      return new Response(f.body as BodyInit, { headers: { ...HEAD, 'content-type': TYPE[r.key.split('.').pop()!] ?? 'application/octet-stream', 'content-disposition': `inline; filename="quote.${r.key.split('.').pop()}"` } });
    }
    if (c.crossSite(req)) return say(403, 'This form was sent from another website, so it was not accepted. Open the site and try again.');
    const type = req.headers.get('content-type') ?? '';
    let p: Record<string, unknown> | null, file: File | null = null;
    if (type.startsWith('multipart/form-data')) {
      if (Number(req.headers.get('content-length') ?? '0') > (MAX_MB + 1) * 1024 * 1024) return say(413, `The file is larger than ${MAX_MB} MB.`);
      const b = await bodyOf(req, (MAX_MB + 1) * 1024 * 1024).catch(() => null), form = b && (await new Response(b as Uint8Array<ArrayBuffer>, { headers: { 'content-type': type } }).formData().catch(() => null));
      const f = form?.get('file');
      file = f instanceof File && f.size > 0 ? f : null;
      try { p = JSON.parse(String(form?.get('quote'))) as Record<string, unknown>; } catch { p = null; }
      if (p) p.what = 'quote';
    } else p = await jsonOf(req, 100_000);
    const what = String(p?.what), name = Object.hasOwn(DO, what) ? DO[what as keyof typeof DO] : undefined;
    if (!p || !name) return say(400, 'That could not be read. Try again.');
    const { what: _what, file_key: _key, ...rest } = p;   // where a file is kept is said by the server only
    let key: string | null = null;
    try {
      if (file) {
        if (file.size > MAX_MB * 1024 * 1024) return say(413, `The file is larger than ${MAX_MB} MB.`);
        const bytes = new Uint8Array(await file.arrayBuffer()), ext = bytes[0] === 0x25 ? 'pdf' : bytes[0] === 0x89 ? 'png' : 'jpg', now = new Date().toISOString();
        const at = `quotes/${now.slice(0, 4)}/${now.slice(5, 7)}/${randomUUID()}.${ext}`, put = await putChecked(await c.store(), at, bytes, file.type);
        if (!put.ok) return say(415, put.message);
        key = at;
      }
      return Response.json(await c.door(staff, 'staff_do', name, key ? { ...rest, file_key: key } : rest), { headers: HEAD });
    } catch (e) {
      if (c.isRefusal(e)) {   // refused, so nothing points at its file; after any other error the save may have worked
        if (key) await (await c.store()).delete(key).catch(() => undefined);
        return say(422, (e as Error).message);
      }
      console.error(`supplier quotes: ${e instanceof Error ? e.name : 'error'}`);
      return say(500, 'That did not save. Try again in a moment.');
    }
  };
}
