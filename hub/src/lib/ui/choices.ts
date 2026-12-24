/** The options of a drop-down as a form shows them. A required one with nothing chosen says so: the browser would show its
 *  first option as if it were chosen, and the form would then refuse it. An optional one can be emptied. */
export function choices(options: Array<[string, string]>, required: boolean, value: string): Array<[string, string]> {
  if (options.some(([v]) => v === '') || (required && value)) return options;
  return [['', required ? 'Choose' : 'None'], ...options];
}

/** A form's one "business:role" choice as the two fields an action takes. */
export function picked(raw: unknown, roleField = 'role'): Record<string, unknown> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const [business, role] = typeof r.pick === 'string' ? r.pick.split(':') : [];
  return { ...r, business: r.business ?? business, [roleField]: r[roleField] ?? role };
}

/** A form error in plain words. A rule's own sentence stays; the checker's own wording ("Invalid option: expected one of")
 *  never reaches a person. */
export function plainIssue(code: string, message: string): string {
  if (!/^(Invalid|Too (small|big)|Unrecognized)/.test(message)) return message;
  return ({ invalid_value: 'Choose one from the list.', invalid_type: 'Fill this in.', invalid_format: 'Check how this is written.', too_small: 'Too short or too low.', too_big: 'Too long or too high.' } as Record<string, string>)[code] ?? 'Check this.';
}
