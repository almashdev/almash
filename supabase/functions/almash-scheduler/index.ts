/**
 * almash-scheduler — Supabase Edge Function
 *
 * Runs hourly via cron: 0 * * * *
 *
 * Handles:
 *   A. 12-hour follow-up for new contacts without a quote
 *   B. Follow-up sequence (3d / 7d / 14d)
 *   C. Bi-monthly marketing (every 60 days)
 *   D. Cross-brand marketing rotation (every 21 days)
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
 *   RESEND_API_KEY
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

// ---------------------------------------------------------------------------
// Template rendering
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Fallback email HTML (used when no template in DB)
// ---------------------------------------------------------------------------

function fallbackEmailHtml(type: string, contact: Contact, brandName: string): string {
  const greeting = contact.name ? `Hi ${contact.name},` : "Hi there,";

  const bodies: Record<string, string> = {
    follow_up_12h: `
      <p>${greeting}</p>
      <p>We noticed you reached out recently but haven't received your quote yet. We'd love to help!</p>
      <p>Reply to this email or give us a call and we'll get everything sorted for you.</p>
      <p>Best,<br/>The ${brandName} Team</p>
    `,
    follow_up_1: `
      <p>${greeting}</p>
      <p>Just following up on your recent inquiry. We want to make sure you have everything you need.</p>
      <p>If you have any questions or would like to move forward, simply reply to this email.</p>
      <p>Best,<br/>The ${brandName} Team</p>
    `,
    follow_up_2: `
      <p>${greeting}</p>
      <p>We're checking in one more time — we'd hate to miss the chance to work with you.</p>
      <p>Let us know if there's anything we can do to help or if your needs have changed.</p>
      <p>Best,<br/>The ${brandName} Team</p>
    `,
    follow_up_3: `
      <p>${greeting}</p>
      <p>This is our final follow-up. We completely understand if the timing wasn't right.</p>
      <p>Whenever you're ready, we're here. Feel free to reach out at any time.</p>
      <p>Best,<br/>The ${brandName} Team</p>
    `,
    marketing: `
      <p>${greeting}</p>
      <p>We have some exciting updates from ${brandName} we think you'll love.</p>
      <p>[PLACEHOLDER: Add seasonal offers, new services, or promotions here]</p>
      <p>Reply to learn more or visit our website.</p>
      <p>Best,<br/>The ${brandName} Team</p>
    `,
    cross_brand: `
      <p>${greeting}</p>
      <p>Did you know the Almash family includes ${brandName}?</p>
      <p>[PLACEHOLDER: Brief intro to the brand + current offer]</p>
      <p>We'd love to introduce you to what we do.</p>
      <p>Best,<br/>The ${brandName} Team</p>
    `,
  };

  const body = bodies[type] ?? `<p>${greeting}</p><p>Thanks for being a valued customer.</p>`;

  return `
<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; color: #333; max-width: 600px; margin: 0 auto; padding: 24px;">
  <h2>${brandName}</h2>
  ${body}
  <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
  <p style="font-size: 12px; color: #aaa;">
    You're receiving this because you contacted one of the Almash family of brands.
    Reply to unsubscribe or reach our team at ${REPLY_TO}.
  </p>
</body>
</html>`.trim();
}

// ---------------------------------------------------------------------------
// Email helper — fetches DB template with fallback
// ---------------------------------------------------------------------------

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
    html: fallbackEmailHtml(emailType, contact, brandName),
  };
}

// ---------------------------------------------------------------------------
// Resend helper
// ---------------------------------------------------------------------------

interface EmailParams {
  from: string;
  to: string;
  subject: string;
  html: string;
}

async function sendEmail(params: EmailParams): Promise<{ id?: string; error?: string }> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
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
      const brandName = BRAND_NAME[contact.source as BrandSource];
      const fromEmail = BRAND_FROM[contact.source as BrandSource];
      const fallbackSubject = `Following up on your inquiry — ${brandName}`;

      const { subject, html } = await buildEmail(
        supabase, "follow_up_12h", contact, contact.source, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        from: fromHeader(contact.source),
        to: contact.email,
        subject,
        html,
      });

      await logEmail(supabase, {
        contactId: contact.id,
        emailType: "follow_up_12h",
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
        results.push(`A: follow_up_12h → ${contact.email}`);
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
    {
      sinceField: "created_at",
      days: 3,
      fromStatus: "quoted",
      toStatus: "follow_up_1",
      emailType: "follow_up_1",
      subjectSuffix: "Checking in",
    },
    {
      sinceField: "created_at",
      days: 7,
      fromStatus: "follow_up_1",
      toStatus: "follow_up_2",
      emailType: "follow_up_2",
      subjectSuffix: "Still here for you",
    },
    {
      sinceField: "created_at",
      days: 14,
      fromStatus: "follow_up_2",
      toStatus: "follow_up_3",
      emailType: "follow_up_3",
      subjectSuffix: "Final follow-up",
    },
  ];

  for (const step of followUpSteps) {
    const cutoff = new Date(
      now.getTime() - step.days * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .eq("status", step.fromStatus)
      .lte("created_at", cutoff);

    for (const contact of contacts ?? []) {
      const brandName = BRAND_NAME[contact.source as BrandSource];
      const fromEmail = BRAND_FROM[contact.source as BrandSource];
      const fallbackSubject = `${brandName} — ${step.subjectSuffix}`;

      const { subject, html } = await buildEmail(
        supabase, step.emailType, contact, contact.source, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        from: fromHeader(contact.source),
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
          .update({
            last_followup_at: now.toISOString(),
            status: step.toStatus,
          })
          .eq("id", contact.id);
        results.push(`B: ${step.emailType} → ${contact.email}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // C. Bi-monthly marketing (every 60 days)
  // -------------------------------------------------------------------------
  {
    const cutoff60 = new Date(
      now.getTime() - 60 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .not("status", "in", '("closed_won","closed_lost")')
      .or(`last_marketing_at.is.null,last_marketing_at.lte.${cutoff60}`);

    for (const contact of contacts ?? []) {
      const brandName = BRAND_NAME[contact.source as BrandSource];
      const fromEmail = BRAND_FROM[contact.source as BrandSource];
      const fallbackSubject = `News & updates from ${brandName}`;

      const { subject, html } = await buildEmail(
        supabase, "marketing", contact, contact.source, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        from: fromHeader(contact.source),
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
  // D. Cross-brand marketing (every 21 days)
  // -------------------------------------------------------------------------
  {
    const cutoff21 = new Date(
      now.getTime() - 21 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: contacts } = await supabase
      .from("contacts")
      .select("*")
      .not("status", "in", '("closed_won","closed_lost")')
      .or(`last_cross_brand_at.is.null,last_cross_brand_at.lte.${cutoff21}`);

    for (const contact of contacts ?? []) {
      const ownSource = contact.source as BrandSource;
      // Pick next brand that isn't the contact's own source
      let crossBrandIndex = (contact.cross_brand_index ?? 0) % BRAND_ORDER.length;
      let crossBrand = BRAND_ORDER[crossBrandIndex];

      // Skip own brand
      let attempts = 0;
      while (crossBrand === ownSource && attempts < BRAND_ORDER.length) {
        crossBrandIndex = (crossBrandIndex + 1) % BRAND_ORDER.length;
        crossBrand = BRAND_ORDER[crossBrandIndex];
        attempts++;
      }

      if (crossBrand === ownSource) continue; // all brands are own brand (shouldn't happen)

      const brandName = BRAND_NAME[crossBrand];
      const fromEmail = BRAND_FROM[crossBrand];
      const fallbackSubject = `Discover ${brandName} — from the Almash family`;

      // For cross_brand, use the cross brand's source for the template
      const { subject, html } = await buildEmail(
        supabase, "cross_brand", contact, crossBrand, brandName, fallbackSubject
      );

      const { id: resendId, error } = await sendEmail({
        from: fromHeader(crossBrand),
        to: contact.email,
        subject,
        html,
      });

      await logEmail(supabase, {
        contactId: contact.id,
        emailType: "cross_brand",
        subject,
        toEmail: contact.email,
        fromEmail,
        resendId,
        success: !error,
        error,
      });

      if (!error) {
        const nextIndex = (crossBrandIndex + 1) % BRAND_ORDER.length;
        await supabase
          .from("contacts")
          .update({
            last_cross_brand_at: now.toISOString(),
            cross_brand_index: nextIndex,
          })
          .eq("id", contact.id);
        results.push(`D: cross_brand (${crossBrand}) → ${contact.email}`);
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, processed: results.length, results }),
    { headers: { "Content-Type": "application/json" } }
  );
});
