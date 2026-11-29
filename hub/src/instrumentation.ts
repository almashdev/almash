// Node entry hook: starts the hub's 30-second sync and minute tick once per server process (spec 6.6, D9).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startTicks } = await import('./lib/server/tick');
    startTicks();
  }
}
