import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const db = auth.db;
  const { data, error } = await db
    .from("tools")
    .select("*")
    .order("category")
    .order("name");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tools: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const db = auth.db;
  const body = await req.json();
  const { name, url, category, description, is_paid, monthly_cost, notes } = body;

  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  const { data, error } = await db
    .from("tools")
    .insert({ name, url: url ?? null, category: category ?? null, description: description ?? null, is_paid: is_paid ?? false, monthly_cost: monthly_cost ?? null, notes: notes ?? null })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tool: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const db = auth.db;
  const body = await req.json();
  const { id, ...rest } = body;

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const allowed = ["name", "url", "category", "description", "is_paid", "monthly_cost", "notes"];
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in rest) updates[key] = rest[key];
  }

  const { data, error } = await db
    .from("tools")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ tool: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const db = auth.db;
  const { id } = await req.json();

  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const { error } = await db.from("tools").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
