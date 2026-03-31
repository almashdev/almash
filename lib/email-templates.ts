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

// ---------------------------------------------------------------------------
// d() helper — reads a field from data handling camelCase / snake_case
// ---------------------------------------------------------------------------

function d(data: Record<string, unknown> | undefined, key: string): string {
  if (!data) return "";
  if (key in data) return data[key] != null ? String(data[key]) : "";
  // Try camelCase variant of snake_case key
  const camel = key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  if (camel in data) return data[camel] != null ? String(data[camel]) : "";
  return "";
}

// ---------------------------------------------------------------------------
// standardEmailHtml — opinionated single-call wrapper for transactional mails
// ---------------------------------------------------------------------------

function standardEmailHtml(
  config: BrandEmailConfig,
  opts: {
    preheader: string;
    heading: string;
    intro: string;
    rows?: [string, string][];
    extraHtml?: string;
    closing?: string;
    ctaText?: string;
    ctaHref?: string;
  }
): string {
  const rowsHtml = (opts.rows ?? [])
    .filter(([, v]) => v !== "" && v != null)
    .map(([label, value]) => detailRow(label, value, config.accentColor))
    .join("");

  const body = `
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#111111;">${opts.heading}</p>
    <p style="margin:0 0 24px;font-size:15px;color:#555555;line-height:1.7;">${opts.intro}</p>
    ${rowsHtml ? detailTable(rowsHtml) : ""}
    ${opts.extraHtml ?? ""}
    ${
      opts.closing
        ? `<p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">${opts.closing}</p>`
        : ""
    }
    ${opts.ctaText && opts.ctaHref ? ctaButton(config, opts.ctaText, opts.ctaHref) : ""}
  `;

  return baseEmailHtml({ config, preheader: opts.preheader, body });
}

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
    // -------------------------------------------------------------------------
    // ZILLIONS
    // -------------------------------------------------------------------------

    case "order_confirmation": {
      const storeName = d(data, "store_name") || config.brandLabel;
      const itemsRaw = data?.items;
      const itemsStr = Array.isArray(itemsRaw)
        ? itemsRaw.map((i) => String(i)).join(", ")
        : d(data, "items");
      return standardEmailHtml(config, {
        preheader: `Your order with ${storeName} is confirmed.`,
        heading: "Your order is confirmed.",
        intro: `Thank you for your order with ${storeName}. We're on it.`,
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Store", d(data, "store_name")],
          ["Total", d(data, "total_cad") || d(data, "total")],
          ["Items", itemsStr],
        ],
        closing: "Reply to this email if you have any questions.",
        ctaText: `Visit ${config.website.replace("https://", "")}`,
        ctaHref: config.website,
      });
    }

    case "order_in_production":
      return standardEmailHtml(config, {
        preheader: "Your order has moved into production.",
        heading: "Your order is in production.",
        intro: "Good news — your order has moved into production.",
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Store", d(data, "store_name")],
        ],
        closing: "We'll notify you when it ships.",
      });

    case "order_shipped": {
      const rows: [string, string][] = [
        ["Order ID", d(data, "order_id")],
        ["Store", d(data, "store_name")],
      ];
      const tracking = d(data, "tracking_number");
      if (tracking) rows.push(["Tracking Number", tracking]);
      return standardEmailHtml(config, {
        preheader: "Your order has shipped.",
        heading: "Your order has shipped.",
        intro: "Your order is on its way.",
        rows,
        closing: "Allow a few business days for delivery. Reply if you have questions.",
      });
    }

    case "order_completed":
      return standardEmailHtml(config, {
        preheader: "Your Zillions order is complete.",
        heading: "Your order is complete.",
        intro: "Your Zillions order has been fulfilled and closed.",
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Store", d(data, "store_name")],
        ],
        closing: "Thank you for your business. We hope you love your merch.",
      });

    case "order_cancelled":
      return standardEmailHtml(config, {
        preheader: "Your order has been cancelled.",
        heading: "Your order has been cancelled.",
        intro: "Your order has been cancelled. If you didn't request this, please get in touch.",
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Store", d(data, "store_name")],
        ],
        closing: "Reply to this email or contact us at info@zillions.ca.",
      });

    case "order_refunded":
      return standardEmailHtml(config, {
        preheader: "A refund has been processed for your order.",
        heading: "Your refund has been processed.",
        intro: "A refund has been issued for your order.",
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Store", d(data, "store_name")],
          ["Refund Amount", d(data, "amount")],
        ],
        closing: "Allow 3–5 business days for the funds to appear.",
      });

    case "payment_failed":
      return standardEmailHtml(config, {
        preheader: "Action required: we couldn't process your payment.",
        heading: "Action required: payment failed.",
        intro: "We were unable to process your payment. Please update your payment method to avoid delays.",
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Store", d(data, "store_name")],
        ],
        ctaText: "Update Payment Method",
        ctaHref: config.website,
      });

    case "quote_sent":
      return standardEmailHtml(config, {
        preheader: `Your quote from ${config.brandLabel} is ready.`,
        heading: "Your quote is ready.",
        intro: "We've put together a quote based on your request.",
        rows: [
          ["Quote ID", d(data, "quote_id")],
          ["Store", d(data, "store_name")],
          ["Estimated Low", d(data, "estimated_low")],
          ["Estimated High", d(data, "estimated_high")],
        ],
        closing: "To accept, reply to this email. Questions? Just ask.",
      });

    case "quote_accepted":
      return standardEmailHtml(config, {
        preheader: "A customer has accepted your quote.",
        heading: "A customer accepted your quote.",
        intro: "Good news — a customer has accepted a quote on your storefront.",
        rows: [
          ["Quote ID", d(data, "quote_id")],
          ["Customer", d(data, "customer_name")],
        ],
        closing: "Log in to your portal to review and proceed.",
        ctaText: "Go to Portal",
        ctaHref: config.website + "/decorator",
      });

    case "invoice_sent":
      return standardEmailHtml(config, {
        preheader: `Invoice from ${config.brandLabel}.`,
        heading: `Invoice from ${config.brandLabel}.`,
        intro: "Your invoice is ready.",
        rows: [
          ["Invoice ID", d(data, "invoice_id")],
          ["Store", d(data, "store_name")],
          ["Amount Due", d(data, "total_cad") || d(data, "total") || d(data, "amount")],
          ["Due Date", d(data, "due_date")],
        ],
        closing: "Reply to this email with any questions about your invoice.",
      });

    case "invoice_paid":
      return standardEmailHtml(config, {
        preheader: "Invoice paid.",
        heading: "Invoice paid.",
        intro: "A client has paid their invoice.",
        rows: [
          ["Invoice ID", d(data, "invoice_id")],
          ["Client", d(data, "client_name")],
          ["Amount", d(data, "total_cad") || d(data, "total") || d(data, "amount_paid")],
        ],
        closing: "Log in to your portal to view details.",
        ctaText: "Go to Portal",
        ctaHref: config.website + "/decorator",
      });

    case "new_storefront_order":
      return standardEmailHtml(config, {
        preheader: "A new order was placed on your storefront.",
        heading: "New order on your storefront.",
        intro: "A customer just placed an order through your Zillions storefront.",
        rows: [
          ["Order ID", d(data, "order_id")],
          ["Customer", d(data, "customer_name")],
          ["Total", d(data, "total_cad") || d(data, "total")],
        ],
        closing: "Log in to your decorator portal to view and manage this order.",
        ctaText: "View Order",
        ctaHref: config.website + "/decorator",
      });

    case "storefront_inquiry":
      return standardEmailHtml(config, {
        preheader: "You have a new inquiry from your storefront.",
        heading: "New inquiry from your storefront.",
        intro: "Someone sent a message through your Zillions storefront.",
        rows: [
          ["From", d(data, "from_name")],
          ["Email", d(data, "from_email")],
          ["Message", d(data, "message")],
        ],
        closing: "Reply to this email to respond directly to the inquiry.",
      });

    case "decorator_application_received":
      return standardEmailHtml(config, {
        preheader: "New decorator application received.",
        heading: "New decorator application.",
        intro: "Someone has applied to become a Zillions decorator.",
        rows: [
          ["Business Name", d(data, "business_name")],
          ["Email", d(data, "email")],
          ["Phone", d(data, "phone")],
          ["Location", d(data, "location")],
          ["Equipment", d(data, "equipment")],
        ],
        closing: "Review the application in the admin portal.",
        ctaText: "Open Admin Portal",
        ctaHref: "https://almash.ca/admin",
      });

    case "decorator_approved": {
      const resetUrl = d(data, "reset_url");
      const loginUrl = d(data, "login_url");
      const extraButtons = [
        resetUrl ? ctaButton(config, "Set Your Password", resetUrl) : "",
        loginUrl ? `<span style="display:inline-block;width:12px;"></span>${ctaButton(config, "Log In to Portal", loginUrl)}` : "",
      ].filter(Boolean).join("");
      return standardEmailHtml(config, {
        preheader: "Your Zillions decorator account has been approved.",
        heading: "You're approved. Welcome to Zillions.",
        intro: "Your decorator account has been approved. Set your password and log in to get started.",
        extraHtml: extraButtons ? `<div style="margin-top:28px;">${extraButtons}</div>` : "",
        closing: "If you have any issues, reply to this email.",
      });
    }

    case "subscription_upgraded":
      return standardEmailHtml(config, {
        preheader: "Your Zillions decorator subscription is now active.",
        heading: "Your subscription is active.",
        intro: "Your Zillions decorator subscription has been upgraded to the paid plan.",
        rows: [["Store", d(data, "store_name")]],
        closing: "Your platform fee has been reduced to 3%. Enjoy the upgrade.",
        ctaText: "Go to Your Portal",
        ctaHref: config.website + "/decorator",
      });

    case "subscription_cancelled":
      return standardEmailHtml(config, {
        preheader: "Your Zillions paid subscription has been cancelled.",
        heading: "Subscription cancelled.",
        intro: "Your Zillions paid subscription has been cancelled.",
        rows: [["Store", d(data, "store_name")]],
        closing: "Your platform fee will revert to 7%. You can re-upgrade at any time from your portal.",
        ctaText: "Re-Upgrade",
        ctaHref: config.website + "/decorator",
      });

    // -------------------------------------------------------------------------
    // CLEANGUYS
    // -------------------------------------------------------------------------

    case "job_request_received":
      return standardEmailHtml(config, {
        preheader: "We received your Clean Guys job request.",
        heading: "We received your request.",
        intro: "Thanks for reaching out to Clean Guys. We've received your job request and will be in touch within a few hours.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Preferred Date", d(data, "preferred_date")],
          ["Notes", d(data, "notes")],
        ],
        closing: "Questions? Reply here or call (647) 575-3377.",
      });

    case "job_quoted":
      return standardEmailHtml(config, {
        preheader: "Your Clean Guys quote is ready.",
        heading: "Your quote is ready.",
        intro: "We've reviewed your request and put together a quote for your service.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Quote Amount", d(data, "quote_amount")],
          ["Valid Until", d(data, "valid_until")],
        ],
        closing: "To accept, reply to this email or call (647) 575-3377.",
        ctaText: "Accept Quote",
        ctaHref: d(data, "quote_url") || config.website,
      });

    case "job_quote_accepted":
      return standardEmailHtml(config, {
        preheader: "Quote accepted — scheduling your service.",
        heading: "Quote accepted. We're on it.",
        intro: "We've received your acceptance and are scheduling your service team. You'll hear from us shortly with a date and time.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Amount", d(data, "quote_amount")],
        ],
        closing: "Questions? Call (647) 575-3377.",
      });

    case "job_assigned":
      return standardEmailHtml(config, {
        preheader: "Your Clean Guys service is scheduled.",
        heading: "Your job is scheduled.",
        intro: "Your Clean Guys team has been assigned.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Team", d(data, "fleet_name")],
          ["Date", d(data, "scheduled_date")],
          ["Time", d(data, "scheduled_time")],
        ],
        closing: "We'll send a reminder the day before. To reschedule, reply to this email.",
      });

    case "job_reminder":
      return standardEmailHtml(config, {
        preheader: "Reminder: your Clean Guys service is tomorrow.",
        heading: "Reminder: your service is tomorrow.",
        intro: "Your Clean Guys service is scheduled for tomorrow.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Team", d(data, "fleet_name")],
          ["Date", d(data, "scheduled_date")],
          ["Time", d(data, "scheduled_time")],
        ],
        closing: "To reschedule, reply as soon as possible or call (647) 575-3377.",
      });

    case "job_en_route":
      return standardEmailHtml(config, {
        preheader: "Your Clean Guys team is on the way.",
        heading: "Your team is on the way.",
        intro: "Your Clean Guys team is en route and should arrive shortly.",
        rows: [
          ["Team", d(data, "fleet_name")],
          ["ETA", d(data, "eta")],
          ["Address", d(data, "address")],
        ],
        closing: "Questions? Call (647) 575-3377.",
      });

    case "job_started":
      return standardEmailHtml(config, {
        preheader: "Your Clean Guys service has started.",
        heading: "Your service has started.",
        intro: "Your Clean Guys team has started working on your property.",
        rows: [
          ["Team", d(data, "fleet_name")],
          ["Address", d(data, "address")],
          ["Start Time", d(data, "start_time")],
        ],
        closing: "We'll notify you when the job is complete.",
      });

    case "job_completed": {
      const photosLink = d(data, "photos_link");
      return standardEmailHtml(config, {
        preheader: "Your Clean Guys service is complete.",
        heading: "Your service is complete.",
        intro: "Your Clean Guys job has been completed. We hope everything looks great.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Team", d(data, "fleet_name")],
          ["Completed", d(data, "completed_at")],
        ],
        closing: "Your invoice will follow shortly. Feedback? Reply anytime.",
        ctaText: photosLink ? "View Before & After Photos" : undefined,
        ctaHref: photosLink || undefined,
      });
    }

    case "job_invoiced":
      return standardEmailHtml(config, {
        preheader: "Invoice from Clean Guys.",
        heading: "Invoice from Clean Guys.",
        intro: "Your service has been invoiced.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Address", d(data, "address")],
          ["Amount Due", d(data, "amount")],
          ["Due Date", d(data, "due_date")],
        ],
        closing: "Pay by Interac e-transfer to info@cleanguys.ca or via the link above.",
        ctaText: "Pay Now",
        ctaHref: d(data, "payment_link") || config.website,
      });

    case "job_invoice_paid":
      return standardEmailHtml(config, {
        preheader: "Payment received — thank you.",
        heading: "Payment received. Thank you.",
        intro: "We've received your payment.",
        rows: [
          ["Service", d(data, "service_type")],
          ["Amount Paid", d(data, "amount_paid")],
          ["Payment Method", d(data, "payment_method")],
          ["Receipt ID", d(data, "receipt_id")],
        ],
        closing: "Thank you for choosing Clean Guys.",
      });

    case "fleet_application_received":
      return standardEmailHtml(config, {
        preheader: "We received your Clean Guys fleet application.",
        heading: "Fleet application received.",
        intro: "Thanks for applying to join the Clean Guys fleet. We'll review your application within 3–5 business days.",
        rows: [
          ["Business Name", d(data, "business_name")],
          ["Services Offered", d(data, "services_offered")],
          ["Contact", d(data, "contact_email")],
        ],
        closing: "Questions? Reply to this email.",
      });

    case "fleet_approved":
      return standardEmailHtml(config, {
        preheader: "Welcome to Clean Guys — your application is approved.",
        heading: "Welcome to Clean Guys.",
        intro: "Your fleet application has been approved. Log in to complete your profile and start receiving jobs.",
        closing: "Keep your availability and service areas up to date.",
        ctaText: "Log In to Your Portal",
        ctaHref: d(data, "portal_url") || config.website,
      });

    // -------------------------------------------------------------------------
    // BACKWARD COMPAT
    // -------------------------------------------------------------------------

    case "subscription_receipt":
      return subscriptionReceiptHtml(config, data);
    case "booking_confirmed":
      return bookingConfirmedHtml(config, data);
    case "device_offer":
      return deviceOfferHtml(config, data);

    // -------------------------------------------------------------------------
    // ADRUNNERS
    // -------------------------------------------------------------------------

    case "campaign_order_received": {
      const artworkStatus = d(data, "artwork_status");
      const uploadUrl = d(data, "artwork_upload_url");
      const closing = /pending/i.test(artworkStatus)
        ? "Artwork hasn't been uploaded yet. We'll send you an upload link shortly."
        : "We'll keep you updated as your campaign progresses.";
      return standardEmailHtml(config, {
        preheader: "Your AdRunners campaign is confirmed.",
        heading: "Campaign order confirmed.",
        intro: "Thanks for placing your AdRunners campaign. Here are the details:",
        rows: [
          ["Campaign ID", d(data, "campaign_id")],
          ["Zones", d(data, "zones")],
          ["Quantity", d(data, "quantity")],
          ["Type", d(data, "type")],
          ["Artwork Status", artworkStatus],
        ],
        closing,
        ctaText: uploadUrl ? "Upload Artwork" : "Visit adrunners.ca",
        ctaHref: uploadUrl || config.website,
      });
    }

    case "campaign_artwork_uploaded":
      return standardEmailHtml(config, {
        preheader: "Artwork received — moving to print review.",
        heading: "Artwork received.",
        intro:
          "We've received your campaign artwork and it's moving to print review. We'll confirm print readiness within 24 hours.",
        rows: [
          ["Campaign ID", d(data, "campaign_id")],
          ["File", d(data, "file_name")],
          ["Zones", d(data, "zones")],
        ],
        closing: "If any adjustments are needed, we'll be in touch.",
      });

    case "campaign_status_update":
      return standardEmailHtml(config, {
        preheader: "Campaign update from AdRunners.",
        heading: "Campaign update.",
        intro: "Here's the latest on your AdRunners campaign:",
        rows: [
          ["Campaign ID", d(data, "campaign_id")],
          ["Status", d(data, "status")],
          ["Zones", d(data, "zones")],
          ["Notes", d(data, "notes")],
        ],
        closing: "We'll notify you again when the status changes.",
      });

    case "campaign_completed":
      return standardEmailHtml(config, {
        preheader: "Your AdRunners campaign is complete.",
        heading: "Campaign complete.",
        intro: "Your AdRunners campaign has been fully distributed. Here's a summary:",
        rows: [
          ["Campaign ID", d(data, "campaign_id")],
          ["Zones Covered", d(data, "zones_covered")],
          ["Quantity Distributed", d(data, "quantity_distributed")],
          ["Completed", d(data, "completed_at")],
        ],
        closing: "Thank you for running with AdRunners. We hope you see great results.",
      });

    case "invoice_sent":
      return standardEmailHtml(config, {
        preheader: `Invoice from ${config.brandLabel}.`,
        heading: `Invoice from ${config.brandLabel}.`,
        intro: "Your invoice is ready.",
        rows: [
          ["Invoice ID", d(data, "invoice_id")],
          ["Campaign ID", d(data, "campaign_id")],
          ["Amount Due", d(data, "amount")],
          ["Due Date", d(data, "due_date")],
        ],
        closing: "Pay by Interac e-transfer to hello@adrunners.ca or via the link above.",
        ctaText: "Pay Now",
        ctaHref: d(data, "payment_link") || config.website,
      });

    case "invoice_paid":
      return standardEmailHtml(config, {
        preheader: "Payment confirmed.",
        heading: "Payment confirmed. Thank you.",
        intro: "We've received your payment.",
        rows: [
          ["Campaign ID", d(data, "campaign_id")],
          ["Amount Paid", d(data, "amount_paid")],
          ["Receipt ID", d(data, "receipt_id")],
        ],
        closing: "Thank you for choosing AdRunners.",
      });

    case "bundle_purchased":
      return standardEmailHtml(config, {
        preheader: "Your AdRunners bundle is confirmed.",
        heading: "Bundle confirmed.",
        intro: "Thanks for purchasing an AdRunners campaign bundle. Here's what's included:",
        rows: [
          ["Bundle Type", d(data, "bundle_type")],
          ["Campaigns Included", d(data, "campaigns_included")],
          ["Zones Per Campaign", d(data, "zones_per_campaign")],
          ["Amount Paid", d(data, "amount_paid")],
        ],
        closing: "To start your first campaign, reply to this email with your target zones.",
        ctaText: "Get Started",
        ctaHref: config.website,
      });

    // -------------------------------------------------------------------------
    // BUYBACKPROGRAM
    // -------------------------------------------------------------------------

    case "submission_received":
      return standardEmailHtml(config, {
        preheader: "Buyback submission received.",
        heading: "Submission received.",
        intro:
          "We've received your device submission. We'll review the details and send you a quote within a few hours.",
        rows: [
          ["Device Type", d(data, "device_type")],
          ["Model", d(data, "model")],
          ["Storage", d(data, "storage")],
          ["Condition", d(data, "condition")],
          ["Carrier", d(data, "carrier")],
        ],
        closing: "No need to send the device yet — wait for your quote first.",
      });

    case "quote_offered":
      return deviceOfferHtml(config, {
        ...data,
        device_model: d(data, "model") || d(data, "device_type"),
        condition: d(data, "condition"),
        offer_amount: d(data, "offer_amount"),
        expires_at: d(data, "offer_expires"),
      });

    case "quote_declined":
      return standardEmailHtml(config, {
        preheader: "Offer declined.",
        heading: "No worries — offer declined.",
        intro:
          "We've noted that you've declined the offer. If your situation changes or you have other devices to sell, we're always here.",
        rows: [
          ["Device Type", d(data, "device_type")],
          ["Model", d(data, "model")],
        ],
        closing: "Prices fluctuate with market conditions. Feel free to submit again anytime.",
        ctaText: "Submit Another Device",
        ctaHref: config.website,
      });

    case "device_received":
      return standardEmailHtml(config, {
        preheader: "We received your device.",
        heading: "We received your device.",
        intro:
          "Your device has arrived and is in our queue for inspection. We'll have it checked and payment processed promptly.",
        rows: [
          ["Device Type", d(data, "device_type")],
          ["Model", d(data, "model")],
          ["Received", d(data, "received_at")],
        ],
        closing: "We'll be in touch shortly with inspection results.",
      });

    case "inspection_complete":
      return standardEmailHtml(config, {
        preheader: "Inspection complete — payout incoming.",
        heading: "Inspection complete.",
        intro:
          "Your device has been inspected and your payout is confirmed. Payment is being processed now.",
        rows: [
          ["Device Type", d(data, "device_type")],
          ["Model", d(data, "model")],
          ["Confirmed Payout", d(data, "confirmed_payout")],
          ["Payment Method", d(data, "payment_method")],
        ],
        closing: "You'll receive a payment confirmation shortly.",
      });

    case "payment_sent":
      return standardEmailHtml(config, {
        preheader: "Your payment has been sent.",
        heading: "Your payment has been sent.",
        intro: "We've sent your buyback payment.",
        rows: [
          ["Device Type", d(data, "device_type")],
          ["Model", d(data, "model")],
          ["Amount", d(data, "amount")],
          ["Payment Method", d(data, "payment_method")],
          ["Reference", d(data, "confirmation_ref")],
        ],
        closing: "If you haven't received it within a few hours, reply to this email.",
      });

    case "device_purchase_confirmed":
      return standardEmailHtml(config, {
        preheader: "Purchase confirmed.",
        heading: "Purchase confirmed.",
        intro: "Thanks for your purchase. Here are your order details:",
        rows: [
          ["Device", d(data, "device_type")],
          ["Model", d(data, "model")],
          ["Storage", d(data, "storage")],
          ["Condition", d(data, "condition")],
          ["Amount Paid", d(data, "amount_paid")],
          ["Estimated Shipping", d(data, "shipping_timeline")],
        ],
        closing: "We'll send tracking information once your device ships.",
      });

    case "device_shipped": {
      const trackingUrl = d(data, "tracking_url");
      return standardEmailHtml(config, {
        preheader: "Your device has shipped.",
        heading: "Your device has shipped.",
        intro: "Your device is on its way.",
        rows: [
          ["Device", d(data, "device_type")],
          ["Model", d(data, "model")],
          ["Carrier", d(data, "carrier")],
          ["Tracking Number", d(data, "tracking_number")],
          ["Estimated Delivery", d(data, "estimated_delivery")],
        ],
        ...(trackingUrl ? { ctaText: "Track Package", ctaHref: trackingUrl } : {}),
      });
    }

    // -------------------------------------------------------------------------
    // ALMASHAUTO
    // -------------------------------------------------------------------------

    case "booking_request_received":
      return standardEmailHtml(config, {
        preheader: "Booking request received.",
        heading: "Booking request received.",
        intro:
          "We've received your rental request and will get back to you within 1 hour to confirm availability.",
        rows: [
          ["Vehicle", d(data, "car_requested")],
          ["Start Date", d(data, "start_date")],
          ["End Date", d(data, "end_date")],
          ["Delivery", d(data, "delivery")],
          ["Delivery Address", d(data, "delivery_address")],
          ["Add-ons", d(data, "add_ons")],
          ["Estimated Total", d(data, "total_estimate")],
        ],
        closing: "You can track your booking status in your portal.",
        ctaText: "View Your Portal",
        ctaHref: d(data, "portal_url") || config.website,
      });

    case "booking_approved":
      return standardEmailHtml(config, {
        preheader: "Your Almash Auto booking is confirmed.",
        heading: "Booking confirmed.",
        intro: "Great news — your rental has been approved. Here are your details:",
        rows: [
          ["Vehicle", d(data, "car")],
          ["Start Date", d(data, "start_date")],
          ["End Date", d(data, "end_date")],
          ["Pickup / Delivery", d(data, "pickup_or_delivery")],
          ["Address", d(data, "delivery_address")],
          ["Total", d(data, "total")],
        ],
        closing:
          "Please upload your driver's license and one additional ID document via the portal before your rental start date.",
        ctaText: "Upload ID Documents",
        ctaHref: d(data, "id_upload_url") || config.website,
      });

    case "booking_counteroffer":
      return standardEmailHtml(config, {
        preheader: "A counteroffer on your Almash Auto booking.",
        heading: "We have a counteroffer.",
        intro:
          "We're unable to fulfill your original request exactly as submitted, but we have an alternative for you:",
        rows: [
          ["Original Dates", d(data, "original_dates")],
          ["Proposed Dates", d(data, "proposed_dates")],
          ["Original Vehicle", d(data, "original_car")],
          ["Proposed Vehicle", d(data, "proposed_car")],
          ["New Total", d(data, "new_total")],
          ["Reason", d(data, "reason")],
        ],
        closing: "Accept or decline via the portal, or reply to this email.",
        ctaText: "Review Counteroffer",
        ctaHref: d(data, "portal_url") || config.website,
      });

    case "booking_counteroffer_accepted":
      return standardEmailHtml(config, {
        preheader: "Counteroffer accepted — booking confirmed.",
        heading: "Booking confirmed.",
        intro: "Thanks for accepting. Your updated booking details are below:",
        rows: [
          ["Vehicle", d(data, "car")],
          ["Start Date", d(data, "start_date")],
          ["End Date", d(data, "end_date")],
          ["Pickup / Delivery", d(data, "pickup_or_delivery")],
          ["Total", d(data, "total")],
        ],
        closing: "Please upload your ID documents via the portal if you haven't already.",
        ctaText: "Upload ID Documents",
        ctaHref: d(data, "id_upload_url") || config.website,
      });

    case "booking_counteroffer_declined":
      return standardEmailHtml(config, {
        preheader: "Counteroffer declined.",
        heading: "Counteroffer declined.",
        intro:
          "We've noted your decision. If you'd like to try different dates or a different vehicle, feel free to submit a new request.",
        ctaText: "Submit New Request",
        ctaHref: config.website,
      });

    case "booking_declined":
      return standardEmailHtml(config, {
        preheader: "Booking request update.",
        heading: "Booking request update.",
        intro: "Unfortunately we're unable to fulfill your rental request at this time.",
        rows: [["Reason", d(data, "reason")]],
        closing: "We'd love to have you as a customer — try different dates or a different vehicle.",
        ctaText: "Try Different Dates",
        ctaHref: config.website,
      });

    case "id_upload_received":
      return standardEmailHtml(config, {
        preheader: "ID documents received.",
        heading: "ID documents received.",
        intro:
          "We've received your ID documents and they're under review. We'll confirm your booking as soon as verification is complete — usually within a few hours.",
        rows: [
          ["Booking ID", d(data, "booking_id")],
          ["Documents Received", d(data, "documents_received")],
        ],
        closing: "No further action needed on your end.",
      });

    case "id_verified":
      return standardEmailHtml(config, {
        preheader: "ID verified — booking fully confirmed.",
        heading: "ID verified. Booking fully confirmed.",
        intro: "Your identity has been verified and your booking is fully confirmed.",
        rows: [
          ["Vehicle", d(data, "car")],
          ["Start Date", d(data, "start_date")],
          ["End Date", d(data, "end_date")],
          ["Pickup / Delivery", d(data, "pickup_or_delivery")],
          ["Address", d(data, "delivery_address")],
          ["Total", d(data, "total")],
        ],
        closing: "On the day of your rental, contact us at 647-575-3377 or reply to this email.",
        ctaText: "View Your Booking",
        ctaHref: d(data, "portal_url") || config.website,
      });

    case "booking_reminder":
      return standardEmailHtml(config, {
        preheader: "Your Almash Auto rental starts tomorrow.",
        heading: "Reminder: rental starts tomorrow.",
        intro: "This is your reminder that your Almash Auto rental begins tomorrow.",
        rows: [
          ["Vehicle", d(data, "car")],
          ["Start Date", d(data, "start_date")],
          ["Start Time", d(data, "start_time")],
          ["Pickup / Delivery", d(data, "pickup_or_delivery")],
          ["Address", d(data, "delivery_address")],
        ],
        closing: "Questions? Call us at 647-575-3377 or reply to this email.",
      });

    case "adjustment_requested":
      return standardEmailHtml(config, {
        preheader: "Adjustment request received.",
        heading: "Adjustment request received.",
        intro:
          "We've received your request to adjust your booking. We'll review and get back to you shortly.",
        rows: [
          ["Booking ID", d(data, "booking_id")],
          ["Requested Changes", d(data, "requested_changes")],
          ["Notes", d(data, "notes")],
        ],
        closing: "We'll confirm or decline the adjustment within a few hours.",
      });

    case "adjustment_approved":
      return standardEmailHtml(config, {
        preheader: "Booking adjustment confirmed.",
        heading: "Adjustment confirmed.",
        intro: "Your booking adjustment has been approved. Updated details below:",
        rows: [
          ["Vehicle", d(data, "car")],
          ["Start Date", d(data, "start_date")],
          ["End Date", d(data, "end_date")],
          ["Pickup / Delivery", d(data, "pickup_or_delivery")],
          ["Total", d(data, "total")],
          ["Changes", d(data, "changes_made")],
        ],
        ctaText: "View Your Booking",
        ctaHref: d(data, "portal_url") || config.website,
      });

    case "adjustment_declined":
      return standardEmailHtml(config, {
        preheader: "Booking adjustment update.",
        heading: "Adjustment declined.",
        intro:
          "We're unable to accommodate the requested adjustment. Your original booking remains unchanged.",
        rows: [
          ["Vehicle", d(data, "car")],
          ["Start Date", d(data, "start_date")],
          ["End Date", d(data, "end_date")],
          ["Reason", d(data, "reason")],
        ],
        closing: "Questions? Reply to this email or call 647-575-3377.",
      });

    default:
      return genericNotifyHtml(config, data);
  }
}

// ---------------------------------------------------------------------------
// Admin notification email — data-driven internal alert for all event types
// ---------------------------------------------------------------------------

export function notifyAdminEmailHtml({
  type,
  source,
  data,
  customerEmail,
}: {
  type: string;
  source: BrandSource;
  data?: Record<string, unknown>;
  customerEmail: string;
}): string {
  const config = BRAND_EMAIL_CONFIG[source];

  const eventLabel = type
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const allFields: Record<string, string> = {
    "Customer Email": customerEmail,
    ...(data
      ? Object.fromEntries(
          Object.entries(data)
            .filter(([, v]) => v !== null && v !== undefined && v !== "")
            .map(([k, v]) => [
              k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
              String(v),
            ])
        )
      : {}),
  };

  const rowsHtml = Object.entries(allFields)
    .map(([label, value]) => detailRow(label, value, config.accentColor))
    .join("");

  const body = `
    <div style="display:inline-block;background:${config.accentColor};border-radius:4px;padding:6px 14px;margin-bottom:20px;">
      <p style="margin:0;font-size:11px;font-weight:700;color:white;text-transform:uppercase;letter-spacing:1px;">Admin Notification</p>
    </div>
    <p style="margin:0 0 6px;font-size:20px;font-weight:700;color:#111111;">${eventLabel}</p>
    <p style="margin:0 0 20px;font-size:14px;color:#666666;">${config.brandLabel} &middot; ${new Date().toLocaleDateString("en-CA")}</p>
    <hr style="border:none;border-top:1px solid #eeeeee;margin:28px 0;" />
    ${rowsHtml ? detailTable(rowsHtml) : ""}
    <p style="margin:20px 0 0;font-size:15px;color:#444444;line-height:1.7;">Log in to the admin portal to take action.</p>
    ${ctaButton(config, "Open Admin Portal", "https://almash.ca/admin")}
  `;

  return baseEmailHtml({
    config,
    preheader: `[${config.brandLabel}] ${eventLabel}`,
    body,
  });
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
