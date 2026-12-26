// An answer that is shown once (a setup password, a new key) in a window of its own on the page, outside React. The row
// whose button was pressed can leave the list with the answer (a hired candidate moves on), or a live update can draw the
// page again: the person still has the password until they close it.
export function keepUntilClosed(text: string, once: boolean) {
  const d = document.createElement('dialog'), p = document.createElement('p'), row = document.createElement('div');
  d.className = 'h-dialog h-kept'; d.setAttribute('aria-label', once ? 'Copy this now' : 'Done');
  p.textContent = text; p.className = once ? 'mono' : 'small'; row.className = 'row';
  const button = (label: string, cls: string, run: () => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `btn btn--sm ${cls}`; b.textContent = label; b.addEventListener('click', run); row.append(b);
    return b;
  };
  if (once) {
    // a person who leaves by the Escape key or a stray tap would lose it for good
    d.addEventListener('cancel', (e) => e.preventDefault());
    const secret = /: (\S+) \(shown once|: (\S+)$/.exec(text);
    const copy = button('Copy', 'btn--primary', () => { void navigator.clipboard?.writeText(secret?.[1] ?? secret?.[2] ?? text).then(() => { copy.textContent = 'Copied'; }, () => undefined); });
  }
  button(once ? 'I have copied it' : 'Close', once ? 'btn--ghost' : 'btn--primary', () => { d.close(); d.remove(); });
  d.append(p, row); document.body.append(d); d.showModal();
}
