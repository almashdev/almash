// Node entry hook: starts the site's minute tick once per server process (no pg_cron, no outside scheduler needed).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startTicks } = await import('./server/tick');
    startTicks();
  }
}
