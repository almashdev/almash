import type { BrandSource } from "./brand-email";

// ---------------------------------------------------------------------------
// Per-brand visual config
// ---------------------------------------------------------------------------

interface BrandEmailConfig {
  headerBg: string;
  headerTextColor: string;
  accentColor: string;
  ctaTextColor: string;
  brandLabel: string;
  website: string;
  phone?: string;
  tagline: string;
}

const BRAND_EMAIL_CONFIG: Record<BrandSource, BrandEmailConfig> = {
  cleanguys: {
    headerBg: "#0EA5A0",
    headerTextColor: "#FFFFFF",
    accentColor: "#0EA5A0",
    ctaTextColor: "#FFFFFF",
    brandLabel: "Clean Guys",
    website: "https://cleanguys.ca",
    phone: "(647) 575-3377",
    tagline: "If you don't take care of your home, we will.",
  },
  almashauto: {
    headerBg: "#0D0D0D",
    headerTextColor: "#F5F0EB",
    accentColor: "#C0392B",
    ctaTextColor: "#F5F0EB",
    brandLabel: "Almash Auto",
    website: "https://almashauto.ca",
    tagline: "Private Mercedes rental fleet. Toronto, Canada.",
  },
  adrunners: {
    headerBg: "#0D0D0D",
    headerTextColor: "#FFFFFF",
    accentColor: "#2B8FE8",
    ctaTextColor: "#FFFFFF",
    brandLabel: "AdRunners",
    website: "https://adrunners.ca",
    tagline: "Door hanger campaigns that generate local customers.",
  },
  buybackprogram: {
    headerBg: "#1A2035",
    headerTextColor: "#FFFFFF",
    accentColor: "#F5A623",
    ctaTextColor: "#1A2035",
    brandLabel: "BuyBack Program",
    website: "https://buybackprogram.ca",
    tagline: "Fast, fair offers on used devices. Same-day payment.",
  },
  zillions: {
    headerBg: "#1A0A08",
    headerTextColor: "#FFFFFF",
    accentColor: "#C4503A",
    ctaTextColor: "#FFFFFF",
    brandLabel: "Zillions",
    website: "https://zillions.ca",
    tagline: "Custom merch production. Toronto-based. Ships across Canada.",
  },
};

// ---------------------------------------------------------------------------
// Base layout wrapper
// ---------------------------------------------------------------------------

function baseEmailHtml({
  config,
  preheader,
  body,
}: {
  config: BrandEmailConfig;
  preheader: string;
  body: string;
}): string {
  const year = new Date().getFullYear();
  const domain = config.website.replace("https://", "");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${config.brandLabel}</title>
</head>
<body style="margin:0;padding:0;background:#efefef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%;mso-line-height-rule:exactly;">

  <!--[if !mso]><!-->
  <div style="display:none;max-height:0;overflow:hidden;font-size:1px;color:#efefef;">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
  <!--<![endif]-->

  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#efefef;">
    <tr>
      <td style="padding:40px 16px;">

        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;margin:0 auto;">

          <!-- Header -->
          <tr>
            <td style="background:${config.headerBg};padding:36px 40px;border-radius:8px 8px 0 0;">
              <p style="margin:0;font-size:24px;font-weight:700;color:${config.headerTextColor};letter-spacing:-0.3px;line-height:1.2;">${config.brandLabel}</p>
              <p style="margin:8px 0 0;font-size:13px;color:${config.headerTextColor};opacity:0.55;line-height:1.5;">${config.tagline}</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#ffffff;padding:40px;">
              ${body}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f7f7f7;padding:24px 40px;border-top:1px solid #e8e8e8;border-radius:0 0 8px 8px;">
              <p style="margin:0;font-size:12px;color:#999999;line-height:1.6;">
                This is an automated message from ${config.brandLabel}. Reply to this email or reach us at
                <a href="mailto:info@almash.ca" style="color:${config.accentColor};text-decoration:none;">info@almash.ca</a>.
              </p>
              <p style="margin:10px 0 0;font-size:11px;color:#cccccc;">
                &copy; ${year} ${config.brandLabel} &middot;
                <a href="${config.website}" style="color:#cccccc;text-decoration:none;">${domain}</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`.trim();
}

// ---------------------------------------------------------------------------
// Shared sub-components
// ---------------------------------------------------------------------------

function ctaButton(config: BrandEmailConfig, text: string, href: string): string {
  return `<a href="${href}" style="display:inline-block;margin-top:28px;padding:13px 28px;background:${config.accentColor};color:${config.ctaTextColor};text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;letter-spacing:0.2px;">${text}</a>`;
}

function divider(): string {
  return `<hr style="border:none;border-top:1px solid #eeeeee;margin:28px 0;" />`;
}

function detailRow(label: string, value: string, accentColor: string): string {
  return `
<tr>
  <td style="padding:10px 0;border-bottom:1px solid #f0f0f0;">
    <span style="font-size:12px;font-weight:600;color:${accentColor};text-transform:uppercase;letter-spacing:0.5px;">${label}</span><br />
    <span style="font-size:15px;color:#333333;line-height:1.5;">${value}</span>
  </td>
</tr>`.trim();
}

function detailTable(rows: string): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:24px 0;">${rows}</table>`;
}

function inquiryBlock(text: string, accentColor: string): string {
  return `
<div style="border-left:3px solid ${accentColor};padding:14px 18px;background:#f9f9f9;margin:24px 0;border-radius:0 4px 4px 0;">
  <p style="margin:0;font-size:14px;color:#555555;line-height:1.6;font-style:italic;">${text}</p>
</div>`.trim();
}

// ---------------------------------------------------------------------------
// Contact confirmation email (one per brand)
// ---------------------------------------------------------------------------

export function confirmationEmailHtml({
  source,
  name,
  inquiry,
}: {
  source: BrandSource;
  name?: string;
  inquiry?: string;
}): string {
  const config = BRAND_EMAIL_CONFIG[source];
  const greeting = name ? `Hi ${name},` : "Hi there,";

  const bodyByBrand: Record<BrandSource, string> = {
    cleanguys: `
      <p style="margin:0 0 16px;font-size:16px;color:#333333;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">
        Thanks for getting in touch with Clean Guys. We have received your request and one of our team members will follow up with you shortly.
      </p>
      ${inquiry ? inquiryBlock(inquiry, config.accentColor) : ""}
      <p style="margin:16px 0;font-size:15px;color:#444444;line-height:1.7;">
        We serve residential and commercial properties across the GTA for window cleaning, gutter cleaning, pressure washing, driveway sealing, and more.
        If you need anything in the meantime, just reply to this email.
      </p>
      ${divider()}
      <p style="margin:0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The Clean Guys Team</strong></p>
      ${ctaButton(config, "Visit cleanguys.ca", config.website)}
    `,

    almashauto: `
      <p style="margin:0 0 16px;font-size:16px;color:#333333;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">
        Thank you for your interest in Almash Auto. We have received your inquiry and will be in touch shortly to discuss availability and pricing.
      </p>
      ${inquiry ? inquiryBlock(inquiry, config.accentColor) : ""}
      <p style="margin:16px 0;font-size:15px;color:#444444;line-height:1.7;">
        Our private Mercedes fleet is available for short and extended rentals in Toronto and the GTA.
        Reply to this email at any time and we will get back to you.
      </p>
      ${divider()}
      <p style="margin:0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The Almash Auto Team</strong></p>
      ${ctaButton(config, "Visit almashauto.ca", config.website)}
    `,

    adrunners: `
      <p style="margin:0 0 16px;font-size:16px;color:#333333;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">
        Thanks for reaching out to AdRunners. We have received your inquiry and will follow up shortly to discuss your campaign.
      </p>
      ${inquiry ? inquiryBlock(inquiry, config.accentColor) : ""}
      <p style="margin:16px 0;font-size:15px;color:#444444;line-height:1.7;">
        AdRunners handles everything from print to distribution, with industry exclusivity per drop zone.
        If you have questions about campaign pricing, neighbourhoods, or availability, reply to this email and we will get back to you.
      </p>
      ${divider()}
      <p style="margin:0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The AdRunners Team</strong></p>
      ${ctaButton(config, "Visit adrunners.ca", config.website)}
    `,

    buybackprogram: `
      <p style="margin:0 0 16px;font-size:16px;color:#333333;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">
        Thanks for contacting BuyBack Program. We have received your message and will be in touch shortly with next steps.
      </p>
      ${inquiry ? inquiryBlock(inquiry, config.accentColor) : ""}
      <p style="margin:16px 0;font-size:15px;color:#444444;line-height:1.7;">
        We buy used iPhones, Androids, iPads, and MacBooks. Drop off locally across the GTA or ship to us. Payment the same day, no listings, no waiting.
        Reply to this email with any questions.
      </p>
      ${divider()}
      <p style="margin:0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The BuyBack Program Team</strong></p>
      ${ctaButton(config, "Get an Estimate", config.website)}
    `,

    zillions: `
      <p style="margin:0 0 16px;font-size:16px;color:#333333;">${greeting}</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">
        Thanks for reaching out to Zillions. We have received your inquiry and will follow up with you shortly.
      </p>
      ${inquiry ? inquiryBlock(inquiry, config.accentColor) : ""}
      <p style="margin:16px 0;font-size:15px;color:#444444;line-height:1.7;">
        We handle screen printing, embroidery, DTF, and DTG for brands that care about quality.
        Toronto-based, shipping across Canada. Reply to this email with any questions about your order.
      </p>
      ${divider()}
      <p style="margin:0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The Zillions Team</strong></p>
      ${ctaButton(config, "Start Your Order", config.website)}
    `,
  };

  return baseEmailHtml({
    config,
    preheader: `We received your message and will follow up shortly.`,
    body: bodyByBrand[source],
  });
}

// ---------------------------------------------------------------------------
// Transactional email templates (notify endpoint)
// ---------------------------------------------------------------------------

export function notifyEmailHtml({
  type,
  source,
  data,
}: {
  type: string;
  source: BrandSource;
  data?: Record<string, unknown>;
}): string {
  const config = BRAND_EMAIL_CONFIG[source];

  switch (type) {
    case "order_confirmation":
      return orderConfirmationHtml(config, data);
    case "subscription_receipt":
      return subscriptionReceiptHtml(config, data);
    case "booking_confirmed":
      return bookingConfirmedHtml(config, data);
    case "device_offer":
      return deviceOfferHtml(config, data);
    default:
      return genericNotifyHtml(config, data);
  }
}

// ---------------------------------------------------------------------------
// order_confirmation
// ---------------------------------------------------------------------------

function orderConfirmationHtml(
  config: BrandEmailConfig,
  data?: Record<string, unknown>
): string {
  const rows = [
    data?.order_id ? detailRow("Order ID", String(data.order_id), config.accentColor) : "",
    data?.total ? detailRow("Total", String(data.total), config.accentColor) : "",
    data?.items ? detailRow("Items", String(data.items), config.accentColor) : "",
    data?.notes ? detailRow("Notes", String(data.notes), config.accentColor) : "",
  ]
    .filter(Boolean)
    .join("");

  const body = `
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#111111;">Your order is confirmed.</p>
    <p style="margin:0 0 24px;font-size:15px;color:#555555;line-height:1.7;">
      Thank you for your order with ${config.brandLabel}. We are processing it now and will keep you updated.
    </p>
    ${rows ? detailTable(rows) : ""}
    <p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">
      Reply to this email if you have any questions about your order.
    </p>
    ${ctaButton(config, `Visit ${config.website.replace("https://", "")}`, config.website)}
  `;

  return baseEmailHtml({
    config,
    preheader: `Your order with ${config.brandLabel} is confirmed.`,
    body,
  });
}

// ---------------------------------------------------------------------------
// subscription_receipt
// ---------------------------------------------------------------------------

function subscriptionReceiptHtml(
  config: BrandEmailConfig,
  data?: Record<string, unknown>
): string {
  const rows = [
    data?.amount ? detailRow("Amount Charged", String(data.amount), config.accentColor) : "",
    data?.period ? detailRow("Billing Period", String(data.period), config.accentColor) : "",
    data?.plan ? detailRow("Plan", String(data.plan), config.accentColor) : "",
  ]
    .filter(Boolean)
    .join("");

  const body = `
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#111111;">Payment receipt.</p>
    <p style="margin:0 0 24px;font-size:15px;color:#555555;line-height:1.7;">
      Your payment to ${config.brandLabel} has been processed. Keep this email for your records.
    </p>
    ${rows ? detailTable(rows) : ""}
    <p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">
      Questions about your billing? Reply to this email and we will sort it out.
    </p>
    ${ctaButton(config, `Visit ${config.website.replace("https://", "")}`, config.website)}
  `;

  return baseEmailHtml({
    config,
    preheader: `Your payment receipt from ${config.brandLabel}.`,
    body,
  });
}

// ---------------------------------------------------------------------------
// booking_confirmed
// ---------------------------------------------------------------------------

function bookingConfirmedHtml(
  config: BrandEmailConfig,
  data?: Record<string, unknown>
): string {
  const rows = [
    data?.service ? detailRow("Service", String(data.service), config.accentColor) : "",
    data?.date ? detailRow("Date", String(data.date), config.accentColor) : "",
    data?.time ? detailRow("Time", String(data.time), config.accentColor) : "",
    data?.location ? detailRow("Location", String(data.location), config.accentColor) : "",
    data?.notes ? detailRow("Notes", String(data.notes), config.accentColor) : "",
  ]
    .filter(Boolean)
    .join("");

  const body = `
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#111111;">Your booking is confirmed.</p>
    <p style="margin:0 0 24px;font-size:15px;color:#555555;line-height:1.7;">
      We have you booked in with ${config.brandLabel}. See the details below.
    </p>
    ${rows ? detailTable(rows) : ""}
    <p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">
      Need to make a change? Reply to this email and we will take care of it.
    </p>
    ${ctaButton(config, `Visit ${config.website.replace("https://", "")}`, config.website)}
  `;

  return baseEmailHtml({
    config,
    preheader: `Your booking with ${config.brandLabel} is confirmed.`,
    body,
  });
}

// ---------------------------------------------------------------------------
// device_offer
// ---------------------------------------------------------------------------

function deviceOfferHtml(
  config: BrandEmailConfig,
  data?: Record<string, unknown>
): string {
  const rows = [
    data?.device_model ? detailRow("Device", String(data.device_model), config.accentColor) : "",
    data?.condition ? detailRow("Condition", String(data.condition), config.accentColor) : "",
    data?.offer_amount ? detailRow("Offer Amount", String(data.offer_amount), config.accentColor) : "",
    data?.expires_at ? detailRow("Offer Expires", String(data.expires_at), config.accentColor) : "",
  ]
    .filter(Boolean)
    .join("");

  const offerAmount = data?.offer_amount ? String(data.offer_amount) : "";

  const body = `
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#111111;">We have an offer for your device.</p>
    <p style="margin:0 0 24px;font-size:15px;color:#555555;line-height:1.7;">
      Thanks for submitting your device to BuyBack Program. Here is your offer.
    </p>
    ${
      offerAmount
        ? `<div style="background:${config.headerBg};border-radius:8px;padding:28px 32px;text-align:center;margin:0 0 24px;">
            <p style="margin:0;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${config.accentColor};">Your Offer</p>
            <p style="margin:12px 0 0;font-size:36px;font-weight:700;color:${config.accentColor};letter-spacing:-1px;">${offerAmount}</p>
            <p style="margin:8px 0 0;font-size:13px;color:#ffffff;opacity:0.6;">Cash or Interac e-transfer, same day</p>
          </div>`
        : ""
    }
    ${rows ? detailTable(rows) : ""}
    <p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">
      To accept this offer, reply to this email or drop off your device at any of our GTA locations.
      Payment is issued the same day your device is inspected.
    </p>
    ${ctaButton(config, "Accept Offer", config.website)}
  `;

  return baseEmailHtml({
    config,
    preheader: offerAmount ? `Your device offer: ${offerAmount}` : `Your device offer from ${config.brandLabel}.`,
    body,
  });
}

// ---------------------------------------------------------------------------
// Generic fallback
// ---------------------------------------------------------------------------

function genericNotifyHtml(
  config: BrandEmailConfig,
  data?: Record<string, unknown>
): string {
  const body = `
    <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">
      You have a new message from ${config.brandLabel}.
    </p>
    ${
      data
        ? Object.entries(data)
            .filter(([, v]) => v !== undefined && v !== null && v !== "")
            .map(([k, v]) => detailRow(k.replace(/_/g, " "), String(v), config.accentColor))
            .join("")
        : ""
    }
    ${ctaButton(config, `Visit ${config.website.replace("https://", "")}`, config.website)}
  `;

  return baseEmailHtml({
    config,
    preheader: `A message from ${config.brandLabel}.`,
    body,
  });
}
