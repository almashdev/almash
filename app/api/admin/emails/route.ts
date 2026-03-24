import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isAdminAuthorized, unauthorizedResponse } from "@/lib/adminAuth";

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) return unauthorizedResponse();
  const { searchParams } = req.nextUrl;
  const source = searchParams.get("source");
  const emailType = searchParams.get("emailType");
  const success = searchParams.get("success");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const sortBy = searchParams.get("sortBy") ?? "sent_at";
  const sortDir = searchParams.get("sortDir") === "asc" ? true : false;
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = 50;
  const offset = (page - 1) * limit;

  const db = getSupabaseAdmin();
  let query = db
    .from("email_log")
    .select(
      `*, contacts(name, source)`,
      { count: "exact" }
    )
    .order(sortBy, { ascending: sortDir })
    .range(offset, offset + limit - 1);

  if (emailType) query = query.eq("email_type", emailType);
  if (success !== null && success !== "") query = query.eq("success", success === "true");
  if (dateFrom) query = query.gte("sent_at", dateFrom);
  if (dateTo) query = query.lte("sent_at", dateTo);

  // Filter by brand source via joined contacts table
  if (source) {
    // We filter on the from_email domain pattern since source is on contacts
    const brandFromMap: Record<string, string> = {
      cleanguys: "@cleanguys.ca",
      almashauto: "@almashauto.ca",
      adrunners: "@adrunners.ca",
      buybackprogram: "@buybackprogram.ca",
      zillions: "@zillions.ca",
    };
    const pattern = brandFromMap[source];
    if (pattern) query = query.ilike("from_email", `%${pattern}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ emails: data, total: count, page, limit });
}
