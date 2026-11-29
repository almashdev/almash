import { internal } from '@/server/internal';

// /internal/v1/* for the hub. The handler needs the address as the hub signed it, so the path and query pass through as received.
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => internal(req);
export const POST = GET;
