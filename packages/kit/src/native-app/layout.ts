// Screen size classes for tablets, split view, landscape and folding devices. Pure, no React Native. The website's wider
// layouts start at 768, so the app does the same: below it the phone layout, from it content is capped and may use two columns.
export type WidthClass = 'compact' | 'medium' | 'expanded';
export const MEDIUM_AT = 768;
export const EXPANDED_AT = 1100;
/** On a tablet or an open fold a tab's large title is the page's own, over its column: the system puts its title at the edge of the space
 *  beside the side menu, away from the words under it. A phone, also on its side, has the system's. */
export const pageTitle = (w: { width: number; height: number }): boolean => Math.min(w.width, w.height) >= 600;
export const widthClass = (w: number): WidthClass => (w >= EXPANDED_AT ? 'expanded' : w >= MEDIUM_AT ? 'medium' : 'compact');
/** The widest a screen's content grows, so a page never stretches across a tablet. A page that is mainly a grid of pictures (`wide`) may. */
export const contentMax = (cls: WidthClass, wide = false): number | undefined => (cls === 'compact' ? undefined : wide ? 1400 : cls === 'medium' ? 720 : 960);
/** Columns for a grid of cards or stats. */
export const columnsFor = (cls: WidthClass): 1 | 2 | 3 => (cls === 'compact' ? 1 : cls === 'medium' ? 2 : 3);

/** A fold or hinge between two screens: its left edge and width when the two screens sit side by side (`vertical`), or its top edge and height when stacked. */
export type Hinge = { x: number; y: number; width: number; height: number };
/** The padding that keeps content clear of the hinge: content uses the larger side. Null when there is no hinge to avoid. */
export function hingeFrame(win: { width: number; height: number }, h: Hinge | null | undefined): { left: number; right: number; top: number; bottom: number } | null {
  if (!h || h.width <= 0 && h.height <= 0) return null;
  if (h.height >= win.height * 0.9) { // a vertical fold: screens side by side
    const leftW = h.x, rightW = win.width - (h.x + h.width);
    return leftW >= rightW ? { left: 0, right: win.width - leftW, top: 0, bottom: 0 } : { left: h.x + h.width, right: 0, top: 0, bottom: 0 };
  }
  if (h.width >= win.width * 0.9) { // a horizontal fold (tabletop): the larger half
    const topH = h.y, botH = win.height - (h.y + h.height);
    return topH >= botH ? { left: 0, right: 0, top: 0, bottom: win.height - topH } : { left: 0, right: 0, top: h.y + h.height, bottom: 0 };
  }
  return null;
}
