import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { searchParams } = req.nextUrl;
  const source = searchParams.get("source");
  const status = searchParams.get("status");
  const search = searchParams.get("search");
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = 100;
  const offset = (page - 1) * limit;

  let query = db
    .from("scrape_leads")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (source) query = query.eq("source", source);
  if (status) query = query.eq("status", status);
  if (search) {
    query = query.or(
      `name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%,company.ilike.%${search}%`
    );
  }

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ leads: data ?? [], total: count, page, limit });
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();

  // Support bulk import: array of leads
  if (Array.isArray(body)) {
    const rows = body.map((b) => ({
      source: b.source,
      name: b.name ?? null,
      email: b.email ?? null,
      phone: b.phone ?? null,
      company: b.company ?? null,
      website: b.website ?? null,
      location: b.location ?? null,
      notes: b.notes ?? null,
      status: b.status ?? "new",
      outreach_method: b.outreach_method ?? null,
    }));
    const { data, error } = await db.from("scrape_leads").insert(rows).select();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ leads: data }, { status: 201 });
  }

  const { source, name, email, phone, company, website, location, notes, status, outreach_method } = body;
  if (!source) return NextResponse.json({ error: "source is required" }, { status: 400 });

  const { data, error } = await db
    .from("scrape_leads")
    .insert({ source, name, email, phone, company, website, location, notes, status: status ?? "new", outreach_method })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lead: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const body = await req.json();
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const allowed = ["source", "name", "email", "phone", "company", "website", "location", "notes", "status", "outreach_method", "last_contacted_at", "converted_contact_id"];
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in rest) updates[key] = rest[key];
  }

  const { data, error } = await db.from("scrape_leads").update(updates).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lead: data });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();

  const db = getSupabaseAdmin();
  const { id } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { error } = await db.from("scrape_leads").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
