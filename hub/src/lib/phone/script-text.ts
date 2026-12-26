import type { BrandScripts } from '../../../../packages/kit/src/comms/calls.ts';

// The scripts of one business as the text an Admin edits, and back. One situation a line, "Title: step; step"; one
// question a line, "Question | Answer". The form opens on what is saved, so a save never wipes the other half.
const lines = (t?: string | null) => (t ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
const code = (t: string, i: number) => `${t.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}-${i}`;

export function scriptText(s: BrandScripts | undefined): { situations: string; faq: string } {
  return { situations: (s?.situations ?? []).map((x) => `${x.title}: ${x.steps.join('; ')}`).join('\n'), faq: (s?.faq ?? []).map((x) => `${x.q} | ${x.a}`).join('\n') };
}

export function readScripts(situations: string | null | undefined, faq: string | null | undefined): { scripts: BrandScripts } | { errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const s = lines(situations).slice(0, 40).map((l, i) => {
    const at = l.indexOf(':'), title = l.slice(0, at).trim(), steps = l.slice(at + 1).split(';').map((x) => x.trim()).filter(Boolean).slice(0, 20);
    if (at < 1 || !title || !steps.length) errors.situations ??= `Line ${i + 1} needs a title, a colon and a step, such as "Asks for a price: Ask what they need; Give the price".`;
    return { code: code(title, i), title: title.slice(0, 120), steps };
  });
  const f = lines(faq).slice(0, 200).map((l, i) => {
    const at = l.indexOf('|'), q = l.slice(0, at).trim(), a = l.slice(at + 1).trim();
    if (at < 1 || !q || !a) errors.faq ??= `Line ${i + 1} needs a question, a | and an answer, such as "Are you open Sunday? | Yes, 10 to 4".`;
    return { code: code(q, i), q: q.slice(0, 200), a: a.slice(0, 1000), keywords: '' };
  });
  return Object.keys(errors).length ? { errors } : { scripts: { situations: s, faq: f } };
}
