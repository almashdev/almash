// Container health for Docker and Caddy: the process is up. /api/health adds the database and the schema check.
export const dynamic = 'force-dynamic';
export const GET = () => new Response('ok', { headers: { 'cache-control': 'no-store' } });
