import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  BrandSource,
  BRAND_FROM,
  BRAND_NAME,
  REPLY_TO,
  fromHeader,
  getResendClient,
} from "@/lib/brand-email";
import { notifyEmailHtml } from "@/lib/email-templates";

const VALID_SOURCES: BrandSource[] = [
  "cleanguys",
  "almashauto",
  "adrunners",
  "buybackprogram",
  "zillions",
];

interface NotifyPayload {
  type: string;
  to: string;
  source: BrandSource;
  data?: Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  let body: NotifyPayload;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { type, to, source, data } = body;

  if (!type || !to || !source) {
    return NextResponse.json(
      { error: "type, to, and source are required" },
      { status: 400 }
    );
  }

  if (!VALID_SOURCES.includes(source)) {
    return NextResponse.json({ error: "Invalid source" }, { status: 400 });
  }

  const brandName = BRAND_NAME[source];
  const fromEmail = BRAND_FROM[source];
  const subject = subjectForType(type, brandName);
  const html = notifyEmailHtml({ type, source, data });

  let resendId: string | undefined;
  let emailSuccess = true;
  let emailError: string | undefined;

  try {
    const resend = getResendClient(source);
    const { data: sendData, error: sendError } = await resend.emails.send({
      from: fromHeader(source),
      to,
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

  await getSupabaseAdmin().from("email_log").insert({
    contact_id: null,
    email_type: type,
    subject,
    to_email: to,
    from_email: fromEmail,
    resend_id: resendId,
    success: emailSuccess,
    error: emailError,
  });

  if (!emailSuccess) {
    return NextResponse.json(
      { error: "Failed to send email", detail: emailError },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, id: resendId }, { status: 200 });
}

// ---------------------------------------------------------------------------
// Subject lines per email type
// ---------------------------------------------------------------------------

function subjectForType(type: string, brandName: string): string {
  const subjects: Record<string, string> = {
    order_confirmation: `Your order with ${brandName} is confirmed`,
    subscription_receipt: `Your ${brandName} subscription receipt`,
    booking_confirmed: `Your booking with ${brandName} is confirmed`,
    device_offer: `Your device offer from ${brandName}`,
  };
  return subjects[type] ?? `Message from ${brandName}`;
}

