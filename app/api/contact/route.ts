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

console.log("[contact] module loaded, RESEND_API_KEY set:", !!process.env.RESEND_API_KEY);
console.log("[contact] SUPABASE_URL set:", !!process.env.NEXT_PUBLIC_SUPABASE_URL);
console.log("[contact] SUPABASE_SERVICE_ROLE_KEY set:", !!process.env.SUPABASE_SERVICE_ROLE_KEY);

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

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  // Allow Vercel preview deployments
  if (/^https:\/\/[a-z0-9-]+(\.vercel\.app)$/.test(origin)) return true;
  return false;
}

function corsHeaders(origin: string | null) {
  const allowed = isAllowedOrigin(origin) ? origin! : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export async function OPTIONS(req: NextRequest) {
  console.log("[contact] OPTIONS preflight from origin:", req.headers.get("origin"));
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

/** Fetch template from DB; fall back to hardcoded HTML if not found */
async function getEmailTemplate(
  source: string,
  emailType: string,
  vars: { name?: string; brandName: string; inquiry?: string }
): Promise<{ subject: string; html: string }> {
  const db = getSupabaseAdmin();
  const { data } = await db
    .from("email_templates")
    .select("subject, html_body")
    .eq("source", source)
    .eq("email_type", emailType)
    .single();

  if (data) {
    const { name, brandName, inquiry } = vars;
    const greeting = name ? `Hi ${name},` : "Hi there,";
    const inquiryBlock = inquiry
      ? `<blockquote style="border-left:3px solid #ccc;padding-left:16px;color:#555;">${inquiry}</blockquote>`
      : "";
    const html = data.html_body
      .replace(/\{\{name\}\}/g, greeting)
      .replace(/\{\{brandName\}\}/g, brandName)
      .replace(/\{\{inquiry_block\}\}/g, inquiryBlock);
    const subject = data.subject.replace(/\{\{brandName\}\}/g, brandName);
    return { subject, html };
  }

  // Fallback
  return {
    subject: `Thanks for reaching out to ${vars.brandName}!`,
    html: confirmationEmailHtml(vars),
  };
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  console.log("[contact] POST received from origin:", origin, "method:", req.method);

  try {
    let body: ContactPayload;

    try {
      body = await req.json();
      console.log("[contact] parsed body:", JSON.stringify(body));
    } catch (err) {
      console.error("[contact] JSON parse error:", err);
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
    console.log("[contact] inserting contact for source:", source);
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
        { error: "Failed to save contact", detail: insertError.message },
        { status: 500, headers: corsHeaders(origin) }
      );
    }

    console.log("[contact] contact inserted, id:", contact.id);

    // 2. Fetch template and send confirmation email
    const brandName = BRAND_NAME[source];
    const fromEmail = BRAND_FROM[source];

    const { subject, html } = await getEmailTemplate(source, "confirmation", { name, brandName, inquiry });

    let resendId: string | undefined;
    let emailSuccess = true;
    let emailError: string | undefined;

    try {
      console.log("[contact] sending email via Resend to:", email);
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
        console.error("[contact] Resend API error:", sendError);
      } else {
        resendId = sendData?.id;
        console.log("[contact] email sent, resend id:", resendId);
      }
    } catch (err) {
      emailSuccess = false;
      emailError = err instanceof Error ? err.message : String(err);
      console.error("[contact] Resend threw:", emailError);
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

    console.log("[contact] done, returning 201");
    return NextResponse.json({ success: true, id: contact.id }, { status: 201, headers: corsHeaders(origin) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.error("[contact] unhandled error:", message, stack);
    return NextResponse.json(
      { error: "Internal server error", detail: message },
      { status: 500, headers: corsHeaders(origin) }
    );
  }
}

// ---------------------------------------------------------------------------
// Fallback email template (used when no DB template exists)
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
