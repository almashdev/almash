import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const db = getSupabaseAdmin();
  const source = req.nextUrl.searchParams.get("source") ?? "";

  let query = db
    .from("contacts")
    .select(
      "id, name, email, phone, source, status, inquiry, notes, fulfillment_stage, payment_amount, service_description, created_at"
    )
    .order("created_at", { ascending: true });

  if (source) query = query.eq("source", source);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ contacts: data ?? [] });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const db = getSupabaseAdmin();
  const body = await req.json();
  const { id, fulfillment_stage, payment_amount, service_description, notes } = body;

  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const allowed: Record<string, unknown> = {};
  if (fulfillment_stage !== undefined) allowed.fulfillment_stage = fulfillment_stage;
  if (payment_amount !== undefined) allowed.payment_amount = payment_amount;
  if (service_description !== undefined) allowed.service_description = service_description;
  if (notes !== undefined) allowed.notes = notes;

  const { data, error } = await db
    .from("contacts")
    .update(allowed)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ contact: data });
}
