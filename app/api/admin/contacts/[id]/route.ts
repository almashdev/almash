import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const { id } = await params;
  const db = getSupabaseAdmin();

  const [contactRes, emailsRes] = await Promise.all([
    db.from("contacts").select("*").eq("id", id).single(),
    db
      .from("email_log")
      .select("*")
      .eq("contact_id", id)
      .order("sent_at", { ascending: false }),
  ]);

  if (contactRes.error) {
    return NextResponse.json({ error: "Contact not found" }, { status: 404 });
  }

  return NextResponse.json({
    contact: contactRes.data,
    emails: emailsRes.data ?? [],
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const { id } = await params;
  const body = await req.json();

  // Only allow safe fields to be updated
  const allowed = [
    "name", "email", "phone", "inquiry", "status", "notes",
    "form_data", "quote_sent_at", "last_followup_at",
    "last_marketing_at", "last_cross_brand_at", "cross_brand_index",
  ];
  const patch: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) patch[key] = body[key];
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("contacts")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}
