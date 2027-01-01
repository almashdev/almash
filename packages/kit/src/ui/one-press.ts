// REQ-149: a hurried person presses Send twice. The second press of the same button of the same form, within the time of a
// double press, never leaves the page: nothing is sent, published or emailed twice. ButtonMotion installs it, which every
// business has in its root layout. A button meant to be pressed fast (plus and minus of a count) says data-again.
export const DOUBLE_PRESS_MS = 800;

/** True for a second send of the same form by the same button within the time of a double press; remembers the first. */
export function onePress(): (form: object, button: object | null, at: number) => boolean {
  const last = new WeakMap<object, { button: object | null; at: number }>();
  return (form, button, at) => {
    const was = last.get(form);
    if (was && was.button === button && at - was.at < DOUBLE_PRESS_MS) return true;
    last.set(form, { button, at });
    return false;
  };
}

/** Installs the one listener; returns the cleanup. It hears a form before React and before the form's own code. */
export function installOnePress(): () => void {
  const again = onePress();
  const hear = (e: SubmitEvent) => {
    const f = e.target;
    if (!(f instanceof HTMLFormElement) || e.submitter?.hasAttribute('data-again')) return;
    if (again(f, e.submitter, Date.now())) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  window.addEventListener('submit', hear, true);
  return () => window.removeEventListener('submit', hear, true);
}
