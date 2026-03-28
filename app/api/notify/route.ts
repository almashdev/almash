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
import { notifyEmailHtml, notifyAdminEmailHtml } from "@/lib/email-templates";

const VALID_SOURCES: BrandSource[] = [
  "cleanguys",
  "almashauto",
  "adrunners",
  "buybackprogram",
  "zillions",
];

// Admin inbox per brand
const ADMIN_EMAILS: Record<BrandSource, string> = {
  zillions: "info@zillions.ca",
  cleanguys: "info@cleanguys.ca",
  adrunners: "hello@adrunners.ca",
  buybackprogram: "sales@buybackprogram.ca",
  almashauto: "info@almashauto.ca",
};

// Admin-triggered events — the owner already knows, skip the admin copy.
// Also includes decorator-recipient types where an admin dupe would be noise.
const ADMIN_TRIGGERED = new Set([
  "order_status_update",
  "order_in_production",
  "order_shipped",
  "order_completed",
  "order_cancelled",
  "order_refunded",
  "payment_failed",
  "quote_sent",
  "decorator_approved",
  "decorator_application_received", // Zillions sends `to` = admin directly
  "new_storefront_order",           // recipient is decorator, not customer
  "storefront_inquiry",             // recipient is decorator, not customer
  "job_quoted",
  "job_assigned",
  "job_invoiced",
  "campaign_status_update",
  "campaign_completed",
  "invoice_sent",
  "device_received",
  "inspection_complete",
  "payment_sent",
  "device_shipped",
  "booking_approved",
  "booking_counteroffer",
  "booking_declined",
  "id_verified",
  "adjustment_approved",
  "adjustment_declined",
  "fleet_approved",
]);

// All known types — anything else gets a 400
const ALL_TYPES = new Set([
  // backward-compat
  "subscription_receipt",
  "booking_confirmed",
  "device_offer",
  // zillions
  "order_confirmation",
  "order_status_update",
  "order_in_production",
  "order_shipped",
  "order_completed",
  "order_cancelled",
  "order_refunded",
  "payment_failed",
  "quote_sent",
  "quote_accepted",
  "invoice_paid",
  "new_storefront_order",
  "storefront_inquiry",
  "decorator_application_received",
  "decorator_approved",
  "subscription_upgraded",
  "subscription_cancelled",
  // cleanguys
  "job_request_received",
  "job_quoted",
  "job_quote_accepted",
  "job_assigned",
  "job_reminder",
  "job_en_route",
  "job_started",
  "job_completed",
  "job_invoiced",
  "job_invoice_paid",
  "fleet_application_received",
  "fleet_approved",
  // adrunners
  "campaign_order_received",
  "campaign_artwork_uploaded",
  "campaign_status_update",
  "campaign_completed",
  "invoice_sent",
  "invoice_paid",
  "bundle_purchased",
  // buybackprogram
  "submission_received",
  "quote_offered",
  "quote_declined",
  "device_received",
  "inspection_complete",
  "payment_sent",
  "device_purchase_confirmed",
  "device_shipped",
  // almashauto
  "booking_request_received",
  "booking_approved",
  "booking_counteroffer",
  "booking_counteroffer_accepted",
  "booking_counteroffer_declined",
  "booking_declined",
  "id_upload_received",
  "id_verified",
  "booking_reminder",
  "adjustment_requested",
  "adjustment_approved",
  "adjustment_declined",
]);

interface NotifyPayload {
  type: string;
  to: string;
  source: BrandSource;
  data?: Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  // Auth
  const auth = req.headers.get("authorization");
  if (!process.env.NOTIFY_SECRET || auth !== `Bearer ${process.env.NOTIFY_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
  if (!ALL_TYPES.has(type)) {
    return NextResponse.json({ error: "Unknown email type" }, { status: 400 });
  }

  const fromEmail = BRAND_FROM[source];
  const brandName = BRAND_NAME[source];
  const resend = getResendClient(source);
  const supabase = getSupabaseAdmin();

  // ── Customer email ────────────────────────────────────────────────────────
  const customerSubject = subjectFor(type, brandName);
  const customerHtml = notifyEmailHtml({ type, source, data });

  let resendId: string | undefined;
  let emailSuccess = true;
  let emailError: string | undefined;

  try {
    const { data: sent, error: err } = await resend.emails.send({
      from: fromHeader(source),
      to,
      replyTo: REPLY_TO,
      subject: customerSubject,
      html: customerHtml,
    });
    if (err) {
      emailSuccess = false;
      emailError = err.message;
    } else {
      resendId = sent?.id;
    }
  } catch (e) {
    emailSuccess = false;
    emailError = e instanceof Error ? e.message : String(e);
  }

  await supabase.from("email_log").insert({
    contact_id: null,
    email_type: type,
    subject: customerSubject,
    to_email: to,
    from_email: fromEmail,
    resend_id: resendId,
    success: emailSuccess,
    error: emailError,
  });

  // ── Admin email (customer-triggered events only) ──────────────────────────
  if (!ADMIN_TRIGGERED.has(type)) {
    const adminTo = ADMIN_EMAILS[source];
    const adminSubject = adminSubjectFor(type, brandName, data);
    const adminHtml = notifyAdminEmailHtml({ type, source, data, customerEmail: to });

    try {
      const { data: adminSent, error: adminErr } = await resend.emails.send({
        from: fromHeader(source),
        to: adminTo,
        replyTo: to,
        subject: adminSubject,
        html: adminHtml,
      });
      await supabase.from("email_log").insert({
        contact_id: null,
        email_type: `${type}_admin`,
        subject: adminSubject,
        to_email: adminTo,
        from_email: fromEmail,
        resend_id: adminSent?.id,
        success: !adminErr,
        error: adminErr?.message ?? null,
      });
    } catch {
      // Admin email failure is non-blocking
    }
  }

  if (!emailSuccess) {
    return NextResponse.json(
      { error: "Failed to send email", detail: emailError },
      { status: 500 }
    );
  }

  return NextResponse.json({ sent: true, type }, { status: 200 });
}

// ── Subject lines ─────────────────────────────────────────────────────────────

function subjectFor(type: string, brand: string): string {
  const s: Record<string, string> = {
    // backward-compat
    subscription_receipt: `Your ${brand} subscription receipt`,
    booking_confirmed: `Your booking with ${brand} is confirmed`,
    device_offer: `Your device offer from ${brand}`,
    // zillions
    order_confirmation: `Your order with ${brand} is confirmed`,
    order_status_update: `Update on your ${brand} order`,
    order_in_production: `Your order is in production`,
    order_shipped: `Your order has shipped`,
    order_completed: `Your order is complete`,
    order_cancelled: `Your order has been cancelled`,
    order_refunded: `Your refund has been processed`,
    payment_failed: `Action required: payment failed`,
    new_storefront_order: `New order on your ${brand} storefront`,
    storefront_inquiry: `New inquiry from your storefront`,
    quote_sent: `Your quote from ${brand}`,
    quote_accepted: `Quote accepted — what happens next`,
    decorator_application_received: `Application received — ${brand}`,
    decorator_approved: `You're approved — welcome to ${brand}`,
    subscription_upgraded: `Your ${brand} subscription is active`,
    subscription_cancelled: `Your ${brand} subscription has been cancelled`,
    // cleanguys
    job_request_received: `Job request received — ${brand}`,
    job_quoted: `Your quote from ${brand}`,
    job_quote_accepted: `Quote accepted — scheduling your job`,
    job_assigned: `Your ${brand} job is scheduled`,
    job_reminder: `Reminder: your ${brand} service is tomorrow`,
    job_en_route: `Your ${brand} team is on the way`,
    job_started: `Your ${brand} service has started`,
    job_completed: `Your ${brand} service is complete`,
    job_invoiced: `Invoice from ${brand}`,
    job_invoice_paid: `Payment received — thank you`,
    fleet_application_received: `Fleet application received — ${brand}`,
    fleet_approved: `Welcome to ${brand} Fleet`,
    // adrunners
    campaign_order_received: `Your ${brand} campaign is confirmed`,
    campaign_artwork_uploaded: `Artwork received — moving to print review`,
    campaign_status_update: `Campaign update from ${brand}`,
    campaign_completed: `Your ${brand} campaign is complete`,
    invoice_sent: `Invoice from ${brand}`,
    invoice_paid: `Payment confirmed — ${brand}`,
    bundle_purchased: `Your ${brand} bundle is confirmed`,
    // buybackprogram
    submission_received: `Buyback submission received`,
    quote_offered: `Your buyback offer from ${brand}`,
    quote_declined: `Offer declined`,
    device_received: `We received your device`,
    inspection_complete: `Inspection complete — payout incoming`,
    payment_sent: `Your payment has been sent`,
    device_purchase_confirmed: `Purchase confirmed — ${brand}`,
    device_shipped: `Your device has shipped`,
    // almashauto
    booking_request_received: `Booking request received — ${brand}`,
    booking_approved: `Your ${brand} booking is confirmed`,
    booking_counteroffer: `A counteroffer on your ${brand} booking`,
    booking_counteroffer_accepted: `Booking confirmed — ${brand}`,
    booking_counteroffer_declined: `Counteroffer declined`,
    booking_declined: `Booking request update`,
    id_upload_received: `ID documents received`,
    id_verified: `ID verified — booking fully confirmed`,
    booking_reminder: `Reminder: your rental starts tomorrow`,
    adjustment_requested: `Adjustment request received`,
    adjustment_approved: `Booking adjustment confirmed`,
    adjustment_declined: `Booking adjustment update`,
  };
  return s[type] ?? `Message from ${brand}`;
}

function adminSubjectFor(
  type: string,
  brand: string,
  data?: Record<string, unknown>
): string {
  const name =
    (data?.name as string) ??
    (data?.customer_name as string) ??
    (data?.business_name as string) ??
    (data?.client_name as string) ??
    "Customer";

  const s: Record<string, string> = {
    order_confirmation: `[${brand}] New order — ${name}`,
    quote_accepted: `[${brand}] Quote accepted — ${name}`,
    decorator_application_received: `[${brand}] New decorator application — ${(data?.business_name as string) ?? name}`,
    subscription_upgraded: `[${brand}] Subscription upgraded — ${name}`,
    subscription_cancelled: `[${brand}] Subscription cancelled — ${name}`,
    job_request_received: `[${brand}] New job request — ${name}`,
    job_quote_accepted: `[${brand}] Quote accepted — ready to assign`,
    job_reminder: `[${brand}] Tomorrow: ${name}`,
    job_en_route: `[${brand}] Fleet en route — ${name}`,
    job_started: `[${brand}] Job started — ${name}`,
    job_completed: `[${brand}] Job complete — review needed`,
    job_invoice_paid: `[${brand}] Payment received — ${name}`,
    fleet_application_received: `[${brand}] New fleet application`,
    campaign_order_received: `[${brand}] New campaign order — ${name}`,
    campaign_artwork_uploaded: `[${brand}] Artwork uploaded — review needed`,
    invoice_paid: `[${brand}] Payment received — ${name}`,
    bundle_purchased: `[${brand}] Bundle purchased — ${name}`,
    submission_received: `[${brand}] New buyback submission — ${name}`,
    quote_declined: `[${brand}] Quote declined — ${name}`,
    device_purchase_confirmed: `[${brand}] Device sold — needs shipping`,
    booking_request_received: `[${brand}] New booking request — ${name}`,
    booking_counteroffer_accepted: `[${brand}] Counteroffer accepted — ${name}`,
    booking_counteroffer_declined: `[${brand}] Counteroffer declined — ${name}`,
    id_upload_received: `[${brand}] ID uploaded — review needed`,
    booking_reminder: `[${brand}] Rental tomorrow — ${name}`,
    adjustment_requested: `[${brand}] Adjustment requested — ${name}`,
  };
  return s[type] ?? `[${brand}] ${type.replace(/_/g, " ")} — ${name}`;
}
