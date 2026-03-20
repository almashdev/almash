# Almash Supabase Deployment Guide

## 1. Run Migrations (Supabase SQL Editor)

Run in order — copy/paste each file into Supabase Dashboard → SQL Editor → New query:

1. `supabase/migrations/001_zillions_schema.sql` — core Zillions tables
2. `supabase/migrations/002_zillions_rls.sql` — RLS policies for Zillions tables
3. `supabase/migrations/003_zillions_storage.sql` — storage RLS policies (run AFTER step 4 below)
4. `supabase/migrations/004_zillions_auth.sql` — auth config reference (apply manually in dashboard)
5. `supabase/migrations/005_crm_schema.sql` — Almash CRM schema + enums

## 2. Create Storage Buckets

Buckets cannot be created via SQL. Run the setup script:

```bash
npx tsx scripts/setup-storage-buckets.ts
```

Then run `003_zillions_storage.sql` to apply storage RLS policies.

## 3. Auth Settings (Supabase Dashboard → Authentication → Settings)

- Email auth: **Enabled**
- Site URL: `https://zillions.ca`
- Additional redirect URLs:
  ```
  https://*.zillions.ca/**
  http://localhost:3000/**
  http://localhost:3001/**
  ```

## 4. Deploy Edge Function

```bash
supabase functions deploy almash-scheduler
```

Then in **Supabase Dashboard → Edge Functions → almash-scheduler → Schedule**, set:

```
0 * * * *
```

(runs every hour on the hour)

### Edge Function Secrets

In **Supabase Dashboard → Edge Functions → almash-scheduler → Secrets**, add:

| Key                            | Value                                        |
|--------------------------------|----------------------------------------------|
| `SUPABASE_URL`                 | https://paiooahgaalwhhdwocel.supabase.co     |
| `SUPABASE_SERVICE_ROLE_KEY`    | (your service role key)                      |
| `RESEND_API_KEY_CLEANGUYS`     | (Resend API key for cleanguys.ca account)    |
| `RESEND_API_KEY_ALMASHAUTO`    | (Resend API key for almashauto.ca account)   |
| `RESEND_API_KEY_ADRUNNERS`     | (Resend API key for adrunners.ca account)    |
| `RESEND_API_KEY_BUYBACKPROGRAM`| (Resend API key for buybackprogram.ca account) |
| `RESEND_API_KEY_ZILLIONS`      | (Resend API key for zillions.ca account)     |

Note: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` may already be injected automatically.

## 5. Vercel Environment Variables

Add these to the **almash.ca** project in Vercel (Settings → Environment Variables):

| Variable                         | Value                                                    |
|----------------------------------|----------------------------------------------------------|
| `NEXT_PUBLIC_SUPABASE_URL`       | `https://paiooahgaalwhhdwocel.supabase.co`               |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`  | (anon key from `.env.local`)                             |
| `SUPABASE_SERVICE_ROLE_KEY`      | (service role key from `.env.local`)                     |
| `RESEND_API_KEY_CLEANGUYS`       | (Resend API key for cleanguys.ca account)                |
| `RESEND_API_KEY_ALMASHAUTO`      | (Resend API key for almashauto.ca account)               |
| `RESEND_API_KEY_ADRUNNERS`       | (Resend API key for adrunners.ca account)                |
| `RESEND_API_KEY_BUYBACKPROGRAM`  | (Resend API key for buybackprogram.ca account)           |
| `RESEND_API_KEY_ZILLIONS`        | (Resend API key for zillions.ca account)                 |

## 6. API Usage

### POST /api/contact

Accepts form submissions from any of the 5 brand sites.

```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "phone": "416-555-0100",
  "inquiry": "I need a quote for office cleaning",
  "source": "cleanguys",
  "form_data": {
    "property_type": "commercial",
    "square_footage": 2000,
    "frequency": "weekly"
  }
}
```

**source** must be one of: `cleanguys` | `almashauto` | `adrunners` | `buybackprogram` | `zillions`

**form_data** is flexible JSONB — include any brand-specific fields:
- cleanguys: `{ property_type, square_footage, frequency }`
- almashauto: `{ vehicle_make, vehicle_model, vehicle_year, service_type }`
- adrunners: `{ quantity, product_type, delivery_date }`
- buybackprogram: `{ device_type, device_model, condition }`
- zillions: `{ quantity, product_type, design_notes }`

### POST /api/notify

For transactional emails sent from brand apps (order confirmations, receipts, booking confirmations, device offers, etc.).

```json
{
  "type": "order_confirmation",
  "to": "customer@example.com",
  "source": "zillions",
  "data": {
    "order_id": "ORD-1234",
    "total": "$250.00",
    "notes": "Rush delivery requested"
  }
}
```

**type** — email template to use. Supported: `order_confirmation` | `subscription_receipt` | `booking_confirmed` | `device_offer`

**source** — brand sending the email, determines which Resend account and FROM address to use

**data** — flexible JSONB with template-specific fields:
- `order_confirmation`: `{ order_id, total, notes }`
- `subscription_receipt`: `{ amount, period }`
- `booking_confirmed`: `{ date, time, location }`
- `device_offer`: `{ device_model, offer_amount, expires_at }`

**Response:** `{ "success": true, "id": "resend-message-id" }` on success, `{ "error": "...", "detail": "..." }` on failure.
