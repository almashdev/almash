/** The portal and tab ids to show for a target: unknown portals are ignored, an unknown tab opens the portal's first tab. */
export function resolveOpen(portals, target) {
    const p = portals.find((x) => x.id === target.portal);
    if (!p)
        return null;
    const t = p.tabs.find((x) => x.id === target.tab);
    return { pid: p.id, tid: t ? t.id : '' };
}
