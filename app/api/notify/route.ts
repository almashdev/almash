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
  const html = htmlForType(type, brandName, data);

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

// ---------------------------------------------------------------------------
// HTML templates per email type
// ---------------------------------------------------------------------------

function htmlForType(
  type: string,
  brandName: string,
  data?: Record<string, unknown>
): string {
  let body: string;

  switch (type) {
    case "order_confirmation":
      body = `
        <p>Thank you for your order!</p>
        ${data?.order_id ? `<p><strong>Order ID:</strong> ${data.order_id}</p>` : ""}
        ${data?.total ? `<p><strong>Total:</strong> ${data.total}</p>` : ""}
        ${data?.notes ? `<p><strong>Notes:</strong> ${data.notes}</p>` : ""}
        <p>We'll be in touch with updates on your order. Reply to this email with any questions.</p>
      `;
      break;

    case "subscription_receipt":
      body = `
        <p>Thanks for your subscription!</p>
        ${data?.amount ? `<p><strong>Amount charged:</strong> ${data.amount}</p>` : ""}
        ${data?.period ? `<p><strong>Period:</strong> ${data.period}</p>` : ""}
        <p>Reply to this email if you have any billing questions.</p>
      `;
      break;

    case "booking_confirmed":
      body = `
        <p>Your booking is confirmed!</p>
        ${data?.date ? `<p><strong>Date:</strong> ${data.date}</p>` : ""}
        ${data?.time ? `<p><strong>Time:</strong> ${data.time}</p>` : ""}
        ${data?.location ? `<p><strong>Location:</strong> ${data.location}</p>` : ""}
        <p>Reply to this email if you need to make any changes.</p>
      `;
      break;

    case "device_offer":
      body = `
        <p>We have an offer ready for your device!</p>
        ${data?.device_model ? `<p><strong>Device:</strong> ${data.device_model}</p>` : ""}
        ${data?.offer_amount ? `<p><strong>Offer:</strong> ${data.offer_amount}</p>` : ""}
        ${data?.expires_at ? `<p><strong>Offer expires:</strong> ${data.expires_at}</p>` : ""}
        <p>Reply to this email to accept or ask any questions.</p>
      `;
      break;

    default:
      body = `<p>You have a new message from ${brandName}.</p>`;
  }

  return `
<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; color: #333; max-width: 600px; margin: 0 auto; padding: 24px;">
  <h2>${brandName}</h2>
  ${body}
  <p>Best,<br/>The ${brandName} Team</p>
  <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
  <p style="font-size: 12px; color: #aaa;">
    This is an automated message. Reply to reach our team at ${REPLY_TO}.
  </p>
</body>
</html>
  `.trim();
}
