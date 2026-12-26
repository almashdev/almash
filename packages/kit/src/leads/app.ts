import { useRef } from 'react';
import { cleanContact, reachable } from './model.ts';

// A form left unfinished, in a phone app: what capture.tsx does on a site, with no browser in it. The app hands in how it keeps one small
// value, how it makes a random id and how it calls its own API (which calls leadOp).
export interface UnsentDeps {
  read: () => Promise<string | null>; keep: (mark: string) => Promise<unknown>; id: () => string;
  post: (body: Record<string, unknown>) => Promise<unknown>;
  /** false for a person who chose only what is needed: nothing unsent is saved */
  allowed?: () => boolean | Promise<boolean>;
}
export interface Unsent { typed: (form: string, about: string | null, raw: { name?: string; email?: string; phone?: string }) => Promise<unknown>; sent: (form: string) => Promise<unknown>; forget: () => Promise<unknown>; look: (about: string, signedIn: boolean) => Promise<unknown> }

/** One for the app. The calls go out one at a time, so a save on its way can never arrive after "sent". */
export function createUnsent(d: UnsentDeps): Unsent {
  let line: Promise<unknown> = Promise.resolve();
  const next = (job: () => Promise<unknown>) => (line = line.then(job).catch(() => undefined));
  const known = async (body: Record<string, unknown>) => { const mark = await d.read(); return mark ? d.post({ mark, ...body }) : undefined; };   // a phone with no mark sent nothing
  return {
    typed: (form, about, raw) => next(async () => {
      const c = cleanContact(raw);
      if (!reachable(c) || (await d.allowed?.()) === false) return;
      let mark = await d.read();
      if (!mark) { mark = d.id(); await d.keep(mark); }
      return d.post({ mark, op: 'typed', form, about, ...c });
    }),
    sent: (form) => next(() => known({ op: 'sent', form })),
    forget: () => next(() => known({ op: 'forget' })),
    // the screen of one item stayed open (supplier-leads): a phone with no mark gets one only for a signed-in person
    look: (about, signedIn) => next(async () => {
      if ((await d.allowed?.()) === false) return;
      let mark = await d.read();
      if (!mark) { if (!signedIn) return; mark = d.id(); await d.keep(mark); }
      return d.post({ mark, op: 'look', about });
    })
  };
}

/** In a form: `left` is the `onBlur` of its name, email and phone fields, `sent` goes where the send worked. */
export function useUnsentForm(u: Unsent, form: string, about: string | null, values: { name?: string; email?: string; phone?: string }): { left: () => void; sent: () => void } {
  const last = useRef('');
  return {
    left: () => { const key = JSON.stringify(cleanContact(values)); if (key !== last.current) { last.current = key; void u.typed(form, about, values); } },
    sent: () => { last.current = ''; void u.sent(form); }
  };
}
