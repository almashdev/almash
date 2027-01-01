// The minute job's steps, one after the other, each on its own (0044).
export interface Step { name: string; run: () => Promise<unknown> }
export interface StepRan { name: string; ok: boolean; ms: number; error?: string }

const running = new Set<string>();
/** Runs every step. One that throws, or does not end within `limitMs`, is recorded as failed and the next one starts. A step
 *  that is still running from an earlier minute is not started a second time beside itself. */
export async function runSteps(steps: readonly Step[], limitMs = 120_000): Promise<StepRan[]> {
  const out: StepRan[] = [];
  for (const s of steps) {
    if (running.has(s.name)) { out.push({ name: s.name, ok: false, ms: 0, error: 'The run before this one has not ended.' }); continue; }
    const from = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    running.add(s.name);
    const work = Promise.resolve().then(s.run).finally(() => running.delete(s.name));
    try {
      await Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`It did not end within ${Math.round(limitMs / 1000)} seconds.`)), limitMs); })]);
      out.push({ name: s.name, ok: true, ms: Date.now() - from });
    } catch (e) {
      work.catch(() => undefined);
      out.push({ name: s.name, ok: false, ms: Date.now() - from, error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
    } finally { clearTimeout(timer); }
  }
  return out;
}
