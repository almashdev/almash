/** The offset that keeps the box (measured WITH the offset it has now) inside the screen, 8px from every edge at most. */
export function clampOffset(off, box, vw, vh, edge = 8) {
    const homeLeft = box.left - off.x, homeTop = box.top - off.y;
    const x = Math.min(Math.max(off.x, edge - homeLeft), vw - edge - box.width - homeLeft);
    const y = Math.min(Math.max(off.y, edge - homeTop), vh - edge - box.height - homeTop);
    return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
}
export const readOff = (raw) => {
    try {
        const j = JSON.parse(raw ?? '');
        return { x: Number(j.x) || 0, y: Number(j.y) || 0 };
    }
    catch {
        return { x: 0, y: 0 };
    }
};
