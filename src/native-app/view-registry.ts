// The server side of the view document (REQ-094): one registry per brand. A view file calls `registry.view(...)` once per
// website route it covers; the brand's /api/m/v1/v/* handler uses `find` to match the path, checks `auth`, and answers
// get() with a ViewDoc or acts[act]() with an ActResult. Pure TypeScript; the brand supplies its own Ctx and Auth levels.
import type { ActResult, ViewDoc } from './view.ts';

export interface ViewDef<Ctx, Auth extends string = string> { route: string; auth: Auth; get: (c: Ctx) => Promise<ViewDoc>; acts?: Record<string, (c: Ctx) => Promise<ActResult>> }

/** Match "/staff/leads/123" against "/staff/leads/:id" (a trailing "*" takes the rest as params.rest). */
export function matchRoute(route: string, path: string): Record<string, string> | null {
  const a = route.split('/').filter(Boolean), b = path.split('/').filter(Boolean);
  const star = a[a.length - 1] === '*';
  if (star ? b.length < a.length - 1 : a.length !== b.length) return null;
  const p: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    const seg = a[i] ?? '', got = b[i] ?? '';
    if (seg === '*') { p.rest = b.slice(i).join('/'); break; }
    if (seg.startsWith(':')) p[seg.slice(1)] = decodeURIComponent(got);
    else if (seg !== got) return null;
  }
  return p;
}

export function createRegistry<Ctx, Auth extends string = string>() {
  const defs: ViewDef<Ctx, Auth>[] = [];
  const dyn = (r: string) => r.split('/').filter((s) => s.startsWith(':') || s === '*').length;
  return {
    view: (d: ViewDef<Ctx, Auth>) => { defs.push(d); },
    all: () => defs,
    /** Literal routes win over :param routes. */
    find(path: string): { def: ViewDef<Ctx, Auth>; params: Record<string, string> } | null {
      const hits = defs.map((d) => ({ def: d, params: matchRoute(d.route, path) })).filter((h): h is { def: ViewDef<Ctx, Auth>; params: Record<string, string> } => !!h.params);
      hits.sort((x, y) => dyn(x.def.route) - dyn(y.def.route));
      return hits[0] ?? null;
    }
  };
}
