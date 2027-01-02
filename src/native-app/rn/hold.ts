import { useEffect } from 'react';

// How many sheets are open. React passes a touch inside a sheet on to the page that opened it, so without this a drag down
// in a sheet also pulled the page behind it and reloaded it (REQ-120).
let open = 0;
/** Keeps pages from hearing a pull while `on`: for a sheet, or for a part of a page that scrolls by itself. */
export function usePullHold(on: boolean): void {
  useEffect(() => { if (!on) return; open++; return () => { open--; }; }, [on]);
}
export const pullHeld = (): boolean => open > 0;
