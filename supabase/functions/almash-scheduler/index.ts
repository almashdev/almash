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
// Resend helper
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
// Email templates (placeholder — replace with branded HTML)
// ---------------------------------------------------------------------------

function emailHtml(type: string, contact: Contact, brandName: string): string {
  const greeting = contact.name ? `Hi ${contact.name},` : "Hi there,";

  const templates: Record<string, string> = {
    follow_up_quote: `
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

  const body = templates[type] ?? `<p>${greeting}</p><p>Thanks for being a valued customer.</p>`;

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
      const subject = `Following up on your inquiry — ${brandName}`;

      const { id: resendId, error } = await sendEmail({
        source: contact.source as BrandSource,
        from: fromHeader(contact.source),
        to: contact.email,
        subject,
        html: emailHtml("follow_up_quote", contact, brandName),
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
      const subject = `${brandName} — ${step.subjectSuffix}`;

      const { id: resendId, error } = await sendEmail({
        source: contact.source as BrandSource,
        from: fromHeader(contact.source),
        to: contact.email,
        subject,
        html: emailHtml(step.emailType, contact, brandName),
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
      const subject = `News & updates from ${brandName}`;

      const { id: resendId, error } = await sendEmail({
        source: contact.source as BrandSource,
        from: fromHeader(contact.source),
        to: contact.email,
        subject,
        html: emailHtml("marketing", contact, brandName),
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
