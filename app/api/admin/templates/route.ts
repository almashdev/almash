import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("email_templates")
    .select("*")
    .order("source")
    .order("email_type");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ templates: data });
}

export async function PUT(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const { source, email_type, subject, html_body } = await req.json();

  if (!source || !email_type || !subject || !html_body) {
    return NextResponse.json({ error: "source, email_type, subject, html_body are required" }, { status: 400 });
  }

  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("email_templates")
    .upsert({ source, email_type, subject, html_body }, { onConflict: "source,email_type" })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}
