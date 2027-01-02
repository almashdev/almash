// REQ-149: a hurried person presses Send twice. The second press of the same button of the same form, within the time of a
// double press, never leaves the page: nothing is sent, published or emailed twice. ButtonMotion installs it, which every
// business has in its root layout. A second press is a new one, and is sent, when anything happened in between: something
// typed, ticked or pressed elsewhere, the form now asks for other things (Next, then Send on the same button), or the form
// refused (a new role=alert in it: nothing was sent). "Sent." is no such answer: a fast server says it in the middle of a
// double press, and the second send would leave after all.
// A button meant to be pressed fast (plus and minus of a count) says data-again.
export const DOUBLE_PRESS_MS = 500;

/** `again` is true for a second send of the same form, asking for the same things, by the same button within the time of a
 *  double press; it remembers the first. `refusal` is what the form refuses with right now. `changed` forgets the press:
 *  what comes next is a new one. */
export function onePress() {
  let last: { form: object; button: object | null; at: number; asks: string; refusal: string } | null = null;
  return {
    again(form: object, button: object | null, at: number, asks = '', refusal = ''): boolean {
      const refused = refusal !== '' && refusal !== last?.refusal;
      if (last && !refused && last.form === form && last.button === button && last.asks === asks && at - last.at < DOUBLE_PRESS_MS) return true;
      last = { form, button, at, asks, refusal };
      return false;
    },
    changed(): void { last = null; },
    /** the button of the last send, so that a press on it is not taken for something else */
    button: () => last?.button ?? null,
  };
}

/** What the form asks for right now: the names of its boxes that can be seen. Another step has other boxes. */
const asksFor = (f: HTMLFormElement) =>
  [...f.elements].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('name') ?? '').join(' ');

/** What the form refuses with right now, or nothing. */
const refusalOf = (f: HTMLFormElement) =>
  [...f.querySelectorAll('[role="alert"]')].map((e) => e.textContent?.trim() ?? '').join(' ').trim();

/** Installs the listeners; returns the cleanup. They hear a form before React and before the form's own code. */
export function installOnePress(): () => void {
  const press = onePress();
  const send = (e: SubmitEvent) => {
    const f = e.target;
    if (!(f instanceof HTMLFormElement) || e.submitter?.hasAttribute('data-again')) return;
    if (press.again(f, e.submitter, Date.now(), asksFor(f), refusalOf(f))) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const change = () => press.changed();
  const click = (e: Event) => {
    const b = press.button();
    if (!(b instanceof Node && e.target instanceof Node && b.contains(e.target))) press.changed();
  };
  const on = [['submit', send], ['input', change], ['change', change], ['click', click]] as [string, EventListener][];
  for (const [k, l] of on) window.addEventListener(k, l, true);
  return () => { for (const [k, l] of on) window.removeEventListener(k, l, true); };
}
