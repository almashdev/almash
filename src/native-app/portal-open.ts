// Open a portal and tab from outside the shell (a tapped push alert, a link). Pure TypeScript, tested with npm test.
export type OpenTarget = { portal: string; tab?: string; n: number };
type P = { id: string; tabs: Array<{ id: string }> };

/** The portal and tab ids to show for a target: unknown portals are ignored, an unknown tab opens the portal's first tab. */
export function resolveOpen(portals: P[], target: OpenTarget): { pid: string; tid: string } | null {
  const p = portals.find((x) => x.id === target.portal);
  if (!p) return null;
  const t = p.tabs.find((x) => x.id === target.tab);
  return { pid: p.id, tid: t ? t.id : '' };
}
