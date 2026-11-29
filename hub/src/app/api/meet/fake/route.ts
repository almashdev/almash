import { NextResponse } from 'next/server';
import { calls } from '@/lib/server/meet';

// The fake media relay (CALLS_PROVIDER=fake; CI and local only, never in production): presence and data messages per room
// in this process's memory, so two browsers can test the slide sync, chat and hands without a media server.
export const dynamic = 'force-dynamic';
type Wire = Record<string, unknown> & { n: number; at: number };
const g = globalThis as unknown as { __meetFake?: Map<string, { n: number; wires: Wire[] }> };
const rooms = (g.__meetFake ??= new Map());
const off = () => calls().provider !== 'fake';
const ROOM = /^hub-(meeting|interview)-[a-z0-9-]{4,60}$/;

export async function GET(req: Request) {
  if (off()) return new NextResponse(null, { status: 404 });
  const u = new URL(req.url);
  const room = u.searchParams.get('room') ?? '';
  if (!ROOM.test(room)) return NextResponse.json({ n: 0, wires: [] });
  const since = Number(u.searchParams.get('since') ?? 0);
  const r = rooms.get(room) ?? { n: 0, wires: [] };
  return NextResponse.json({ n: r.n, wires: r.wires.filter((w: Wire) => w.n > since) });
}
export async function POST(req: Request) {
  if (off()) return new NextResponse(null, { status: 404 });
  const b = (await req.json().catch(() => null)) as { room?: string; wire?: Record<string, unknown> } | null;
  if (!b?.room || !ROOM.test(b.room) || !b.wire) return new NextResponse(null, { status: 400 });
  const r = rooms.get(b.room) ?? { n: 0, wires: [] };
  r.n += 1;
  r.wires.push({ ...b.wire, n: r.n, at: Date.now() });
  if (r.wires.length > 300) r.wires.splice(0, r.wires.length - 300);
  rooms.set(b.room, r);
  return new NextResponse(null, { status: 204 });
}
