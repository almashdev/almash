/**
 * almash-scheduler — Supabase Edge Function
 *
 * Runs hourly via cron: 0 * * * *
 *
 * Handles:
 *   A. 12-hour follow-up for new contacts without a quote
 *   B. Follow-up sequence (3d / 7d / 14d)
 *   C. Bi-monthly marketing (every 60 days)
 *   D. Cross-brand list enrollment (every 21 days)
 *
 * Deploy:
 *   supabase functions deploy almash-scheduler
 *
 * Schedule (Supabase Dashboard → Edge Functions → almash-scheduler):
 *   0 * * * *
 *
 * Required env vars (set in Supabase Dashboard → Edge Functions → Secrets):
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   RESEND_API_KEY_CLEANGUYS
 *   RESEND_API_KEY_ALMASHAUTO
 *   RESEND_API_KEY_ADRUNNERS
 *   RESEND_API_KEY_BUYBACKPROGRAM
 *   RESEND_API_KEY_ZILLIONS
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type BrandSource =
  | "cleanguys"
  | "almashauto"
  | "adrunners"
  | "buybackprogram"
  | "zillions";

type LeadStatus =
  | "new"
  | "quoted"
  | "follow_up_1"
  | "follow_up_2"
  | "follow_up_3"
  | "closed_won"
  | "closed_lost";

interface Contact {
  id: string;
  name: string | null;
  email: string;
  source: BrandSource;
  status: LeadStatus;
  created_at: string;
  quote_sent_at: string | null;
  last_followup_at: string | null;
  last_marketing_at: string | null;
  cross_brand_index: number;
  last_cross_brand_at: string | null;
  inquiry: string | null;
}

// ---------------------------------------------------------------------------
// Brand config
// ---------------------------------------------------------------------------

const BRAND_FROM: Record<BrandSource, string> = {
  cleanguys: "info@cleanguys.ca",
  almashauto: "info@almashauto.ca",
  adrunners: "info@adrunners.ca",
  buybackprogram: "info@buybackprogram.ca",
  zillions: "info@zillions.ca",
};

const BRAND_RESEND_KEY: Record<BrandSource, string> = {
  cleanguys: "RESEND_API_KEY_CLEANGUYS",
  almashauto: "RESEND_API_KEY_ALMASHAUTO",
  adrunners: "RESEND_API_KEY_ADRUNNERS",
  buybackprogram: "RESEND_API_KEY_BUYBACKPROGRAM",
  zillions: "RESEND_API_KEY_ZILLIONS",
};

const BRAND_NAME: Record<BrandSource, string> = {
  cleanguys: "Clean Guys",
  almashauto: "Almash Auto",
  adrunners: "Ad Runners",
  buybackprogram: "BuyBack Program",
  zillions: "Zillions",
};

const REPLY_TO = "info@almash.ca";

const BRAND_ORDER: BrandSource[] = [
  "cleanguys",
  "almashauto",
  "adrunners",
  "buybackprogram",
  "zillions",
];

function fromHeader(source: BrandSource): string {
  return `${BRAND_NAME[source]} <${BRAND_FROM[source]}>`;
}

// ---------------------------------------------------------------------------
// Brand colours / templates
// ---------------------------------------------------------------------------

const BRAND_COLOR: Record<BrandSource, string> = {
  cleanguys:      "#0EA5A0",
  almashauto:     "#0D0D0D",
  adrunners:      "#0D0D0D",
  buybackprogram: "#1A2035",
  zillions:       "#1A0A08",
};

const BRAND_ACCENT: Record<BrandSource, string> = {
  cleanguys:      "#0EA5A0",
  almashauto:     "#C0392B",
  adrunners:      "#2B8FE8",
  buybackprogram: "#F5A623",
  zillions:       "#C4503A",
};

const BRAND_WEBSITE: Record<BrandSource, string> = {
  cleanguys:      "cleanguys.ca",
  almashauto:     "almashauto.ca",
  adrunners:      "adrunners.ca",
  buybackprogram: "buybackprogram.ca",
  zillions:       "zillions.ca",
};

const BRAND_TAGLINE: Record<BrandSource, string> = {
  cleanguys:      "If you don't take care of your home, we will.",
  almashauto:     "Private Mercedes rental fleet. Toronto, Canada.",
  adrunners:      "Door hanger campaigns that generate local customers.",
  buybackprogram: "Fast, fair offers on used devices. Same-day payment.",
  zillions:       "Custom merch production. Toronto-based. Ships across Canada.",
};

type EmailType = "follow_up_quote" | "follow_up_1" | "follow_up_2" | "follow_up_3" | "marketing";

interface BrandTemplates {
  follow_up_quote: (name: string) => string;
  follow_up_1:     (name: string) => string;
  follow_up_2:     (name: string) => string;
  follow_up_3:     (name: string) => string;
  marketing:       (name: string) => string;
}

const BRAND_TEMPLATES: Record<BrandSource, BrandTemplates> = {

  cleanguys: {
    follow_up_quote: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">We noticed you reached out for a window cleaning quote. We would love to get those windows sparkling for you!</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Just reply to this email with your address and we will get a quote back to you quickly. Residential and commercial jobs welcome across the GTA.</p>`,
    follow_up_1: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Following up on your recent inquiry with Clean Guys. We want to make sure you got everything you needed.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">If you're still looking for a quote or want to book a cleaning, just reply here and we will take it from there.</p>`,
    follow_up_2: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">We're checking in one more time. We would hate to miss the chance to work with you!</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">If the timing wasn't right before, no problem. We're ready whenever you are. Reply or call us anytime.</p>`,
    follow_up_3: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">This is our last follow-up. We completely understand if now isn't the right time.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Whenever your windows need attention, we'll be here. Reach out anytime at cleanguys.ca.</p>`,
    marketing: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Spring is the perfect time for a fresh start on your home. Clean Guys is now booking residential and commercial window cleans across the GTA.</p>
      <p style="margin:0;font-size:15px;color:#444444;font-weight:600;">Reply to book your clean or get a free quote.</p>`,
  },

  almashauto: {
    follow_up_quote: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Thanks for reaching out to Almash Auto. We want to make sure you got the info you were looking for.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Whether you're buying, renting, or just exploring your options, reply to this email and we will get back to you fast.</p>`,
    follow_up_1: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Just checking in on your inquiry with Almash Auto. We're here to help and want to make sure you have everything you need.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply anytime. We typically respond the same day.</p>`,
    follow_up_2: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">We don't want to miss the opportunity to work with you. If your situation or timeline has changed, just let us know.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply here or reach us directly and we will make it easy.</p>`,
    follow_up_3: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">This is our final follow-up. No pressure. Whenever you're ready to move forward with a vehicle, we'd love to help.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">You can always find us at almashauto.ca.</p>`,
    marketing: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">New inventory just landed at Almash Auto. Whether you're looking to upgrade, rent, or just explore what's available, now is a great time to connect.</p>
      <p style="margin:0;font-size:15px;color:#444444;font-weight:600;">Reply to this email or visit almashauto.ca to see what's available.</p>`,
  },

  adrunners: {
    follow_up_quote: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Thanks for reaching out to AdRunners. We specialize in door hanger advertising, putting your message directly in the hands of your target neighbourhood.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">We can distribute up to 5,000 door hangers per day per region. Reply with your target area and we will put together a campaign plan for you.</p>`,
    follow_up_1: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Following up on your AdRunners inquiry. Local advertising works best when it's consistent. We would love to help you get your campaign off the ground.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply here to discuss your target area, timeline, and budget. No obligation.</p>`,
    follow_up_2: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Still thinking about your advertising campaign? We're here when you're ready.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Door hanger distribution is one of the most cost-effective ways to reach local customers. Just reply and we will handle the rest.</p>`,
    follow_up_3: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Last check-in from us. Whenever you're ready to run a local campaign, AdRunners is here to help make it happen.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Visit adrunners.ca or reply anytime to get started.</p>`,
    marketing: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Looking for a better way to reach local customers? AdRunners delivers your message directly to residential doors, up to 5,000 per day per region.</p>
      <p style="margin:0;font-size:15px;color:#444444;font-weight:600;">Reply to start planning your next campaign.</p>`,
  },

  buybackprogram: {
    follow_up_quote: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Thanks for reaching out to BuyBack Program. We would love to get you an offer on your device.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Just reply with the make, model, and condition of your device and we will send you a quote. Quick and no obligation.</p>`,
    follow_up_1: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Following up on your BuyBack Program inquiry. If you're still looking to sell your device, we're ready to make you an offer.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply with your device details and we will get back to you with a number.</p>`,
    follow_up_2: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Still have that device sitting around? We buy phones, tablets, laptops, and more, even if they're older models.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply anytime to get your offer. Takes less than a minute.</p>`,
    follow_up_3: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">This is our last follow-up. If you decide to sell your device down the road, we would love to make you an offer.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Find us at buybackprogram.ca whenever you're ready.</p>`,
    marketing: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">We're actively buying devices right now: phones, tablets, laptops, and more. Get cash for your old tech in just a few steps.</p>
      <p style="margin:0;font-size:15px;color:#444444;font-weight:600;">Reply with your device model to get a free, no-obligation offer today.</p>`,
  },

  zillions: {
    follow_up_quote: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Thanks for reaching out to Zillions. We received your inquiry and will follow up shortly about your order.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply if you have any questions or want to get started. We're happy to help.</p>`,
    follow_up_1: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Just following up on your Zillions inquiry. Whether it's screen printing, embroidery, DTF, or DTG, we would love to help you get your merch done right.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply anytime with questions.</p>`,
    follow_up_2: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Still thinking about your merch order? Zillions handles everything from print to production. Toronto-based, shipping across Canada.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Reply here and we will point you in the right direction.</p>`,
    follow_up_3: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Last note from us. Whenever you're ready to get your order started, Zillions is here.</p>
      <p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Visit zillions.ca to start your order or get a free quote anytime.</p>`,
    marketing: (n) => `
      <p style="margin:0 0 16px;font-size:15px;color:#333333;">Hi${n},</p>
      <p style="margin:0 0 16px;font-size:15px;color:#444444;line-height:1.7;">Your brand deserves merch that looks as good as what you do. Zillions handles screen printing, embroidery, DTF, and DTG for brands that care about quality. Fast turnaround, no middleman.</p>
      <p style="margin:0;font-size:15px;color:#444444;font-weight:600;">Reply or visit zillions.ca to start your order.</p>`,
  },
};

function emailHtml(type: string, contact: Contact, _brandName: string): string {
  const source   = contact.source as BrandSource;
  const name     = contact.name ? ` ${contact.name}` : "";
  const headerBg = BRAND_COLOR[source];
  const accent   = BRAND_ACCENT[source];
  const label    = BRAND_NAME[source];
  const tagline  = BRAND_TAGLINE[source];
  const website  = BRAND_WEBSITE[source];
  const tmpl     = BRAND_TEMPLATES[source];
  const bodyFn   = tmpl[type as EmailType] ?? ((_n: string) =>
    `<p style="margin:0 0 16px;font-size:15px;color:#444444;">Hi${_n},</p><p style="margin:0;font-size:15px;color:#444444;line-height:1.7;">Thanks for being a valued customer of ${label}.</p>`
  );
  const body  = bodyFn(name);
  const year  = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${label}</title>
</head>
<body style="margin:0;padding:0;background:#efefef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#efefef;">
    <tr><td style="padding:40px 16px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">
        <tr>
          <td style="background:${headerBg};padding:32px 40px;border-radius:8px 8px 0 0;">
            <p style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">${label}</p>
            <p style="margin:8px 0 0;font-size:13px;color:#ffffff;opacity:0.55;">${tagline}</p>
          </td>
        </tr>
        <tr>
          <td style="background:#ffffff;padding:40px;">
            ${body}
            <p style="margin:24px 0 0;font-size:15px;color:#444444;">Best,<br /><strong style="color:#111111;">The ${label} Team</strong></p>
            <a href="https://${website}" style="display:inline-block;margin-top:24px;padding:12px 24px;background:${accent};color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;">Visit ${website}</a>
          </td>
        </tr>
        <tr>
          <td style="background:#f7f7f7;padding:24px 40px;border-top:1px solid #e8e8e8;border-radius:0 0 8px 8px;">
            <p style="margin:0;font-size:12px;color:#999999;line-height:1.6;">
              You are receiving this because you contacted one of the Almash family of brands.
              Reply to this email or reach us at <a href="mailto:${REPLY_TO}" style="color:${accent};text-decoration:none;">${REPLY_TO}</a>.
            </p>
            <p style="margin:10px 0 0;font-size:11px;color:#cccccc;">&copy; ${year} ${label} &middot; ${website}</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();
}

// ---------------------------------------------------------------------------
// Template cache (per invocation)
// ---------------------------------------------------------------------------

const templateCache = new Map<string, { subject: string; html_body: string } | null>();

async function getTemplate(
  supabase: ReturnType<typeof createClient>,
  source: string,
  emailType: string
): Promise<{ subject: string; html_body: string } | null> {
  const key = `${source}:${emailType}`;
  if (templateCache.has(key)) return templateCache.get(key)!;

  const { data } = await supabase
    .from("email_templates")
    .select("subject, html_body")
    .eq("source", source)
    .eq("email_type", emailType)
    .single();

  templateCache.set(key, data ?? null);
  return data ?? null;
}

function renderTemplate(
  template: { subject: string; html_body: string },
  contact: Contact,
  brandName: string
): { subject: string; html: string } {
  const greeting = contact.name ? `Hi ${contact.name},` : "Hi there,";
  const html = template.html_body
    .replace(/\{\{name\}\}/g, greeting)
    .replace(/\{\{brandName\}\}/g, brandName)
    .replace(/\{\{inquiry_block\}\}/g, "");
  const subject = template.subject.replace(/\{\{brandName\}\}/g, brandName);
  return { subject, html };
}

async function buildEmail(
  supabase: ReturnType<typeof createClient>,
  emailType: string,
  contact: Contact,
  source: BrandSource,
  brandName: string,
  fallbackSubject: string
): Promise<{ subject: string; html: string }> {
  const template = await getTemplate(supabase, source, emailType);
  if (template) {
    return renderTemplate(template, contact, brandName);
  }
  return {
    subject: fallbackSubject,
    html: emailHtml(emailType, contact, brandName),
  };
}

// ---------------------------------------------------------------------------
// Resend helper (per-brand API key)
// ---------------------------------------------------------------------------

interface EmailParams {
  source: BrandSource;
  from: string;
  to: string;
  subject: string;
  html: string;
}

async function sendEmail(params: EmailParams): Promise<{ id?: string; error?: string }> {
  const apiKey = Deno.env.get(BRAND_RESEND_KEY[params.source]);
  if (!apiKey) {
    return { error: `Missing env var: ${BRAND_RESEND_KEY[params.source]}` };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: params.from,
      to: params.to,
      reply_to: REPLY_TO,
      subject: params.subject,
      html: params.html,
    }),
  });

  const body = await res.json();
  if (!res.ok) {
    return { error: body?.message ?? "Resend error" };
  }
  return { id: body.id };
}

// ---------------------------------------------------------------------------
// Log helper
// ---------------------------------------------------------------------------

async function logEmail(
  supabase: ReturnType<typeof createClient>,
  {
    contactId,
    emailType,
    subject,
    toEmail,
    fromEmail,
    resendId,
    success,
    error,
  }: {
    contactId: string;
    emailType: string;
    subject: string;
    toEmail: string;
    fromEmail: string;
    resendId?: string;
    success: boolean;
    error?: string;
  }
) {
  await supabase.from("email_log").insert({
    contact_id: contactId,
    email_type: emailType,
    subject,
    to_email: toEmail,
    from_email: fromEmail,
    resend_id: resendId,
    success,
    error,
  });
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------

Deno.serve(async (_req) => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const now = new Date();
  const results: string[] = [];

  // -------------------------------------------------------------------------
  // A. 12-hour follow-up
  //    Criteria: status = 'new', created_at >= 12h ago, quote_sent_at is null
  // -------------------------------------------------------------------------
  {
    const cutoff = new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .eq("status", "new")
      .lte("created_at", cutoff)
      .is("quote_sent_at", null);

    for (const contact of contacts ?? []) {
      const source = contact.source as BrandSource;
      const brandName = BRAND_NAME[source];
      const fromEmail = BRAND_FROM[source];
      const fallbackSubject = `Following up on your inquiry — ${brandName}`;

      const { subject, html } = await buildEmail(
        supabase, "follow_up_quote", contact, source, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        source,
        from: fromHeader(source),
        to: contact.email,
        subject,
        html,
      });

      await logEmail(supabase, {
        contactId: contact.id,
        emailType: "follow_up_quote",
        subject,
        toEmail: contact.email,
        fromEmail,
        resendId,
        success: !error,
        error,
      });

      if (!error) {
        await supabase
          .from("contacts")
          .update({ last_followup_at: now.toISOString(), status: "quoted" })
          .eq("id", contact.id);
        results.push(`A: follow_up_quote → ${contact.email}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // B. Follow-up sequence
  // -------------------------------------------------------------------------
  const followUpSteps: {
    sinceField: "created_at";
    days: number;
    fromStatus: LeadStatus;
    toStatus: LeadStatus;
    emailType: string;
    subjectSuffix: string;
  }[] = [
    { sinceField: "created_at", days: 3,  fromStatus: "quoted",      toStatus: "follow_up_1", emailType: "follow_up_1", subjectSuffix: "Checking in" },
    { sinceField: "created_at", days: 7,  fromStatus: "follow_up_1", toStatus: "follow_up_2", emailType: "follow_up_2", subjectSuffix: "Still here for you" },
    { sinceField: "created_at", days: 14, fromStatus: "follow_up_2", toStatus: "follow_up_3", emailType: "follow_up_3", subjectSuffix: "Final follow-up" },
  ];

  for (const step of followUpSteps) {
    const cutoff = new Date(now.getTime() - step.days * 24 * 60 * 60 * 1000).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .eq("status", step.fromStatus)
      .lte("created_at", cutoff);

    for (const contact of contacts ?? []) {
      const source = contact.source as BrandSource;
      const brandName = BRAND_NAME[source];
      const fromEmail = BRAND_FROM[source];
      const fallbackSubject = `${brandName} — ${step.subjectSuffix}`;

      const { subject, html } = await buildEmail(
        supabase, step.emailType, contact, source, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        source,
        from: fromHeader(source),
        to: contact.email,
        subject,
        html,
      });

      await logEmail(supabase, {
        contactId: contact.id,
        emailType: step.emailType,
        subject,
        toEmail: contact.email,
        fromEmail,
        resendId,
        success: !error,
        error,
      });

      if (!error) {
        await supabase
          .from("contacts")
          .update({ last_followup_at: now.toISOString(), status: step.toStatus })
          .eq("id", contact.id);
        results.push(`B: ${step.emailType} → ${contact.email}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // C. Bi-monthly marketing (every 60 days)
  // -------------------------------------------------------------------------
  {
    const cutoff60 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .not("status", "in", '("closed_won","closed_lost")')
      .or(`last_marketing_at.is.null,last_marketing_at.lte.${cutoff60}`);

    for (const contact of contacts ?? []) {
      const source = contact.source as BrandSource;
      const brandName = BRAND_NAME[source];
      const fromEmail = BRAND_FROM[source];
      const fallbackSubject = `News & updates from ${brandName}`;

      const { subject, html } = await buildEmail(
        supabase, "marketing", contact, source, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        source,
        from: fromHeader(source),
        to: contact.email,
        subject,
        html,
      });

      await logEmail(supabase, {
        contactId: contact.id,
        emailType: "marketing",
        subject,
        toEmail: contact.email,
        fromEmail,
        resendId,
        success: !error,
        error,
      });

      if (!error) {
        await supabase
          .from("contacts")
          .update({ last_marketing_at: now.toISOString() })
          .eq("id", contact.id);
        results.push(`C: marketing → ${contact.email}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // D. Cross-brand list enrollment (every 21 days)
  //    Adds the contact to one new brand's contact list per cycle.
  //    The new contact row starts at status='new' and flows through the
  //    standard sequence (A → B) naturally from there.
  // -------------------------------------------------------------------------
  {
    const cutoff21 = new Date(now.getTime() - 21 * 24 * 60 * 60 * 1000).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .not("status", "in", '("closed_won","closed_lost")')
      .or(`last_cross_brand_at.is.null,last_cross_brand_at.lte.${cutoff21}`);

    for (const contact of contacts ?? []) {
      const ownSource = contact.source as BrandSource;

      // Pick the next brand in rotation that isn't their own
      let crossBrandIndex = (contact.cross_brand_index ?? 0) % BRAND_ORDER.length;
      let crossBrand = BRAND_ORDER[crossBrandIndex];
      let attempts = 0;
      while (crossBrand === ownSource && attempts < BRAND_ORDER.length) {
        crossBrandIndex = (crossBrandIndex + 1) % BRAND_ORDER.length;
        crossBrand = BRAND_ORDER[crossBrandIndex];
        attempts++;
      }
      if (crossBrand === ownSource) continue;

      // Skip if already on that brand's list
      const { data: existing } = await supabase
        .from("contacts")
        .select("id")
        .eq("email", contact.email)
        .eq("source", crossBrand)
        .maybeSingle();

      if (existing) {
        // Already enrolled — advance index and move on
        const nextIndex = (crossBrandIndex + 1) % BRAND_ORDER.length;
        await supabase
          .from("contacts")
          .update({ cross_brand_index: nextIndex, last_cross_brand_at: now.toISOString() })
          .eq("id", contact.id);
        results.push(`D: skip (already enrolled) ${crossBrand} → ${contact.email}`);
        continue;
      }

      // Enroll: insert a fresh contact row for the new brand
      const { error: insertError } = await supabase.from("contacts").insert({
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        source: crossBrand,
        status: "new",
      });

      if (!insertError) {
        const nextIndex = (crossBrandIndex + 1) % BRAND_ORDER.length;
        await supabase
          .from("contacts")
          .update({ last_cross_brand_at: now.toISOString(), cross_brand_index: nextIndex })
          .eq("id", contact.id);
        results.push(`D: enrolled ${crossBrand} → ${contact.email}`);
      } else {
        results.push(`D: insert failed ${crossBrand} → ${contact.email}: ${insertError.message}`);
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, processed: results.length, results }),
    { headers: { "Content-Type": "application/json" } }
  );
});
