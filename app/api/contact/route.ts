import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  BrandSource,
  BRAND_FROM,
  BRAND_NAME,
  REPLY_TO,
  fromHeader,
} from "@/lib/brand-email";

const resend = new Resend(process.env.RESEND_API_KEY!);

const VALID_SOURCES: BrandSource[] = [
  "cleanguys",
  "almashauto",
  "adrunners",
  "buybackprogram",
  "zillions",
];

const ALLOWED_ORIGINS = [
  "https://cleanguys.ca",
  "https://www.cleanguys.ca",
  "https://almashauto.ca",
  "https://www.almashauto.ca",
  "https://adrunners.ca",
  "https://www.adrunners.ca",
  "https://buybackprogram.ca",
  "https://www.buybackprogram.ca",
  "https://zillions.ca",
  "https://www.zillions.ca",
];

function corsHeaders(origin: string | null) {
  const allowed =
    origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(origin),
  });
}

interface ContactPayload {
  name?: string;
  email: string;
  phone?: string;
  inquiry?: string;
  source: BrandSource;
  form_data?: Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  let body: ContactPayload;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders(origin) });
  }

  const { name, email, phone, inquiry, source, form_data } = body;

  if (!email || !source) {
    return NextResponse.json(
      { error: "email and source are required" },
      { status: 400, headers: corsHeaders(origin) }
    );
  }

  if (!VALID_SOURCES.includes(source)) {
    return NextResponse.json({ error: "Invalid source" }, { status: 400, headers: corsHeaders(origin) });
  }

  // 1. Insert contact
  const { data: contact, error: insertError } = await getSupabaseAdmin()
    .from("contacts")
    .insert({
      name,
      email,
      phone,
      inquiry,
      source,
      form_data,
      status: "new",
    })
    .select()
    .single();

  if (insertError) {
    console.error("[contact] insert error:", insertError);
    return NextResponse.json(
      { error: "Failed to save contact" },
      { status: 500, headers: corsHeaders(origin) }
    );
  }

  // 2. Send confirmation email via Resend
  const fromEmail = BRAND_FROM[source];
  const brandName = BRAND_NAME[source];
  const subject = `Thanks for reaching out to ${brandName}!`;

  const html = confirmationEmailHtml({ name, brandName, inquiry });

  let resendId: string | undefined;
  let emailSuccess = true;
  let emailError: string | undefined;

  try {
    const { data: sendData, error: sendError } = await resend.emails.send({
      from: fromHeader(source),
      to: email,
      replyTo: REPLY_TO,
      subject,
      html,
    });

    if (sendError) {
      emailSuccess = false;
      emailError = sendError.message;
    } else {
      resendId = sendData?.id;
    }
  } catch (err) {
    emailSuccess = false;
    emailError = err instanceof Error ? err.message : String(err);
  }

  // 3. Log the send
  await getSupabaseAdmin().from("email_log").insert({
    contact_id: contact.id,
    email_type: "confirmation",
    subject,
    to_email: email,
    from_email: fromEmail,
    resend_id: resendId,
    success: emailSuccess,
    error: emailError,
  });

  if (!emailSuccess) {
    console.error("[contact] email send error:", emailError);
  }

  return NextResponse.json({ success: true, id: contact.id }, { status: 201, headers: corsHeaders(origin) });
}

// ---------------------------------------------------------------------------
// Email templates (placeholder — replace with branded HTML)
// ---------------------------------------------------------------------------

function confirmationEmailHtml({
  name,
  brandName,
  inquiry,
}: {
  name?: string;
  brandName: string;
  inquiry?: string;
}) {
  const greeting = name ? `Hi ${name},` : "Hi there,";
  return `
<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; color: #333; max-width: 600px; margin: 0 auto; padding: 24px;">
  <h2>${brandName}</h2>
  <p>${greeting}</p>
  <p>Thanks for reaching out! We've received your inquiry and will get back to you shortly.</p>
  ${inquiry ? `<blockquote style="border-left: 3px solid #ccc; padding-left: 16px; color: #555;">${inquiry}</blockquote>` : ""}
  <p>In the meantime, feel free to reply to this email with any questions.</p>
  <p>Best,<br/>The ${brandName} Team</p>
  <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
  <p style="font-size: 12px; color: #aaa;">
    This is an automated confirmation. Reply to this email to reach our team at info@almash.ca.
  </p>
</body>
</html>
  `.trim();
}
