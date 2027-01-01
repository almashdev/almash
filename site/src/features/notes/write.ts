import type { Ask, TickResult } from '../../../../packages/kit/src/blog/index.ts';

export interface NoteWriteDeps {
  /** One pipeline run with the model call it is given. */
  run(ask: Ask): Promise<TickResult>;
  ask: Ask;
  /** Takes one of the day's write tries. False: none is left. */
  claim(): Promise<boolean>;
  /** The real result of a run that wrote or tried to, for job_ran 'notes_write'. */
  record(ok: boolean, error: string | null, ms: number): Promise<unknown>;
}

/** One quiet-blog write. A try is taken only when the model is about to be asked, so a run with nothing due costs none.
 *  A run that asked no model and broke nothing records nothing: an old failure must not look mended. */
export async function writeNote(d: NoteWriteDeps): Promise<void> {
  const from = Date.now();
  let claimed: boolean | undefined;
  const { write } = await d.run(async (system, user) => {
    claimed ??= await d.claim();
    return claimed ? d.ask(system, user) : { ok: false, message: 'no write try is left today' };
  });
  if (write.done !== 'error' && !claimed) return;
  const error = write.done === 'error' ? write.message
    : write.done === 'failed' ? write.message ?? `the post did not pass the checks: ${write.problems.join('; ')}`
    : null;
  await d.record(write.done === 'published', error, Date.now() - from);
}
