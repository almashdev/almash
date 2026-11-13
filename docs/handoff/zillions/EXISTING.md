# Zillions: the existing code

What the current `almashdev/zillions` repository does (snapshot `0c4eb08`), read file by file, so the new project builds on it and loses nothing. Statuses per inventory row are in `BUILD_PLAN.md`; features with no inventory row are in its "Existing site: rows not in the inventory" table.

## Stack and versions

- Next.js 14.2 (App Router), React 18, TypeScript 5, Tailwind 3.4, hosted on Vercel (one deployment for every storefront; wildcard subdomain).
- Supabase (`@supabase/ssr` 0.9, `supabase-js` 2.99): the shared Almash project (the same project holds the Almash CRM and these tables). Customer and decorator auth is Supabase Auth.
- Stripe 20 (`stripe`, `@stripe/react-stripe-js`, `@stripe/stripe-js`): PaymentIntents with Payment Element, Connect Standard for decorators, Checkout for the paid plan.
- Fabric.js 7 (canvas editor), zustand 5 (cart in localStorage), react-dropzone, sharp, date-fns, react-hot-toast, lucide-react.
- Declared but unused: `@anthropic-ai/sdk` (AI chat planned, not built), `react-email` / `@react-email/components` (emails are sent by the Almash relay instead).
- Tests: Jest + ts-jest, `__tests__/pricing.test.ts` (45 cases on the pricing engine). No e2e, no CI workflow (only `setup-supabase.yml`, a manual one-off).
- `next.config.mjs`: ESLint ignored during builds; remote images from SanMar, Supabase, placehold.co, Unsplash, Pexels; `Access-Control-Allow-Origin: *` with credentials on every `/api/*` route.
- `vercel.json`: one cron, `/api/cron/sync-sanmar` daily 06:00 UTC.

## Pages and routes

Storefront (every page is tenant-aware: Zillions on the root domain, a decorator on `<slug>.<root>` or its custom domain):

| Route | What it does |
|---|---|
| `/` | Home: hero, services, categories, bundles teaser, print-shop teaser (Zillions copy only on the Zillions tenant) |
| `/catalog` | Product grid from `products` (active only), no filters |
| `/product/[id]` | Product editor: Fabric.js canvas per side with print-area bounds, design upload, method (screen print, embroidery, DTF, DTG), locations, ink colours 1-6, stitch count, print size, sides, speed tier, quantity by size, live price breakdown, quantity-tier nudge, free-shipping bar, upsell of other products, add to cart with the canvas render |
| `/cart` | Cart from the zustand store (localStorage) |
| `/checkout` | Contact and shipping form, creates a PaymentIntent, Stripe Payment Element |
| `/order/[id]` | Thank-you page that reads the order by id or PaymentIntent id with the service key |
| `/quote` | Quote form with live estimate (price range ±15%); posts to `https://almash.ca/api/contact` (source `zillions`) |
| `/contact` | Contact form; `/api/contact` forwards to `https://almash.ca/api/contact` |
| `/bundles` | Six fixed-price bundles (CA$649 to CA$2,499) |
| `/services/screen-printing`, `/services/embroidery`, `/services/dtf`, `/services/dtg` | Method pages with copy and price tables (there is no `/services` index, yet the sitemap lists it) |
| `/for-print-shops` | Decorator programme pitch (free and paid tiers) and application form to `/api/decorator-applications` |
| `/blog`, `/blog/[slug]` | Posts read from `https://almash.ca/api/blogs?source=zillions` |
| `/account/login`, `/account/signup`, `/account/reset-password` | Customer sign-in: password or email code (OTP), sign-up, reset |
| `/account/orders`, `/account/orders/[id]` | Customer order list and detail (by signed-in email) |
| `/auth/callback` | Exchanges the auth code, then redirects to `almash.ca/confirm` (or the reset page) |
| `/decorator/signup`, `/decorator/login`, `/decorator/onboarding` | Decorator application, sign-in, Stripe Connect onboarding |
| `/decorator/dashboard` | One 1,400-line client component: orders (status, manual orders), quotes, invoices (create, mark paid), pricing overrides, branding (logo, colours, name), custom domain (paid), Stripe Connect, plan upgrade |
| `/admin` | Password sign-in (server action), decorator applications (approve), orders and quotes (manual create, status), "sync SanMar" button |
| `/admin/products`, `/admin/pricing`, `/admin/invoices`, `/admin/customers` | Product list and add, pricing matrix overrides for the Zillions tenant, invoices, customer CSV import |
| `robots.ts`, `sitemap.ts` | Robots disallow admin, portals, api, cart, checkout; sitemap of 7 static URLs |

API routes (32): `account/orders` (+`[id]`), `admin/{applications/[id]/approve, customers/import, decorators, invoices (+[id]/mark-paid), orders (+[id]), pricing, products, quotes}`, `canvas-render`, `checkout/create-payment-intent`, `contact`, `cron/sync-sanmar`, `decorator/{create-tenant, invoices (+[id]/mark-paid), orders (+[id]), pricing, quotes (+[id]), stripe/connect, stripe/callback, subscription, update-branding, update-domain}`, `decorator-applications`, `exchange-rate`, `upload`, `upsell`, `webhooks/stripe`.

## Forms and where submissions go

| Form | Goes to |
|---|---|
| Quote (`/quote`) | Almash relay `almash.ca/api/contact` → Almash `contacts` table + Resend confirmation (Zillions brand) |
| Contact (`/contact`) | `/api/contact` → Almash relay, same as above |
| Print-shop application (`/for-print-shops`, `/decorator/signup`) | `decorator_applications` table; email through `almash.ca/api/notify` |
| Checkout | Stripe PaymentIntent + `orders` / `order_items` (status `pending`); webhook moves it on |
| Customer sign-up / sign-in | Supabase Auth (the Almash trigger also copies every sign-up into the CRM `contacts` list) |
| Admin and decorator screens | Their API routes with the service key |

## Data and backends

Tables (migrations `001` to `008`): `tenants`, `products`, `product_print_areas`, `orders`, `order_items`, `order_routing` (no UI), `quotes`, `tenant_pricing`, `customer_profiles`, `decorator_applications`, `design_uploads`, `chat_sessions` (unused), `invoices`, `imported_customers`; enums `tenant_plan`, `speed_tier` (economy, standard, rush), `quote_status`, `order_routing_status`, `decorator_application_status`. Seeds: print areas per product type (`003`), placeholder products and Gildan styles (`004`, `005`).

Storage buckets: `design-uploads` (50 MB, 24 h signed links), `canvas-renders` (7 day links).

Env var names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PAID_PLAN_PRICE_ID`, `SANMAR_API_USER`, `SANMAR_API_PASSWORD`, `SANMAR_API_BASE_URL`, `CRON_SECRET`, `NOTIFY_SECRET`, `ADMIN_PASSWORD`, `ADMIN_EMAIL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_ROOT_DOMAIN`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`.

## Integrations

- Stripe: PaymentIntents (CAD), Connect Standard (destination charge + `application_fee_amount` from `tenants.platform_fee_pct`, default 7), Checkout subscription for the decorator paid plan, webhook (`payment_intent.succeeded`, `payment_failed`, `charge.refunded`, `customer.subscription.updated/deleted`) with signature check.
- Email: none in this repo. `lib/email/sendOrderConfirmation.ts` posts to `https://almash.ca/api/notify` (bearer `NOTIFY_SECRET`); the Almash repo holds the Zillions templates (21 types) and the Resend key.
- SanMar Canada PromoStandards: `lib/sanmar/client.ts` and `sync.ts` are stubs awaiting credentials; the nightly cron calls them.
- Exchange rate: `open.er-api.com`, 2.5% markup, 1 h cache, fallback 0.73 (`/api/exchange-rate`, `lib/currency/context.tsx`, CAD/USD toggle).
- WhatsApp: floating button to the tenant's phone (falls back to the shared business line).
- Shopify (phase 1, outside this repo): the live store with theme templates, a `PRICING.js` calculator and Klaviyo; `PROJECT.md` describes it.

## Content worth keeping

- Pricing engine `lib/pricing/{matrices,engine,types,tenantPricing}.ts` and its 45 tests: screen print by colours × quantity tier, setup per colour, embroidery by stitch count with digitizing fee and thread-colour surcharge, DTF by size and colour multiplier, DTG by size, garment base prices, speed multipliers and business-day ranges, rush minimum, free shipping CA$500 / flat CA$25, quantity tiers 24/50/100/250/500, price range. Note: `PROJECT.md` section 6 tables and `matrices.ts` differ (setup per colour 50 vs 100, digitizing 90 vs 180); the code is what customers see today, confirm before moving the numbers into settings.
- Canvas editor `components/editor/*` and `lib/editor/canvasUtils.ts` (print-area bounds per side, PNG export, design transform).
- Print-area definitions per product type (`003_print_areas_seed.sql`, `PROJECT.md` 7.3).
- Bundles (6 packages with contents and prices), the four method pages, the print-shop pitch, home copy.
- Decorator model: free tier on a subdomain with "Powered by Zillions", paid tier with custom domain and lower fee, per-decorator pricing, order routing (planned).
- Brand: red `#cc0000`, black `#0a0a0a`, grey `#f5f5f5`; Bebas Neue, Barlow Condensed, Barlow; logo files in `public/`.
- `TRANSFER.md` "bugs fixed" list (13 items) as regression tests.

## Quality notes

Security (fix in R1, before any data moves):

1. **A hard-coded Shopify Admin API token is in `PROJECT.md` (section 10). Rotate it in Shopify now; never copy the file as is.** `PROJECT.md` also holds the owner's personal details; do not carry them into the new repo.
2. Admin sign-in sets cookie `admin_auth=1`; every admin page and `/api/admin/*` route only checks that value, so anyone can set the cookie by hand and get full admin access. Replace with hub SSO.
3. Checkout trusts the browser: `create-payment-intent` sums `lineTotal` from the posted cart, so a customer can pay any amount. Price every line on the server from the pricing engine.
4. `/api/decorator/create-tenant` has no sign-in check and takes `userId` from the body.
5. `/api/upload` and `/api/canvas-render` are open to anyone, take `tenantId` from the body and accept SVG.
6. `/order/[id]` reads with the service key and builds a PostgREST `.or()` filter from the URL value (filter injection); an order page should need a signed token.
7. Tenant context: middleware puts `x-tenant-*` on the response, not on the forwarded request, while `lib/tenant.ts` reads request headers; confirm a client cannot send its own `x-tenant-id` (set them through `NextResponse.next({ request: { headers } })` and strip incoming ones).
8. `Access-Control-Allow-Origin: *` with credentials on every API route.
9. Middleware does a Supabase auth call and a tenant lookup on every request (slow; cache the tenant map).

Bugs and gaps: `/admin` calls `/api/admin/logout` (route missing) and `/api/cron/sync-sanmar` from the browser (needs the cron secret, so it always fails); `STRIPE_PAID_PLAN_PRICE_ID` unset breaks the upgrade; SanMar sync stubbed; AI chat not built (`chat_sessions` unused); `order_routing` has no UI; sitemap lists `/services` (404) and omits product and blog pages; no JSON-LD, no canonical tags on most pages; auth emails land on `almash.ca/confirm` instead of the Zillions domain; speed tiers in docs say `super_rush`, the enum says `economy/standard/rush`; prices are constants in code; v0-style leftovers: none; old docs `PROJECT.md`, `TRANSFER.md` describe Vercel-specific setup that no longer applies.

## Keep or replace

| Keep (port as is, then adapt) | Replace |
|---|---|
| Pricing engine + tests, canvas editor, editor selectors and price panel, print-area seed, bundles, method pages, print-shop page, decorator dashboard features, per-tenant pricing, manual orders and quotes, invoices, customer import, currency toggle, brand tokens and logos | Admin cookie (hub SSO), customer/decorator Supabase project (own Auth on the server), Vercel cron (minute tick), Almash email relay (kit email outbox, Zillions theme), browser-priced checkout (server pricing, Stripe Checkout or PaymentIntent from server totals), WhatsApp button (shared line + live chat), blog via Almash API (own posts or hub feed), Shopify (import once, then retire) |

## Hosting cutover (owner rule 2026-11-13)

The site runs on Vercel today. No Vercel in the target: the cutover is "move from Vercel to the Cloudflare Worker (OpenNext, as CarmaCars), then delete the Vercel project". Remove every `@vercel/*` package and `vercel.json` while importing the code. The one Vercel cron (`/api/cron/sync-sanmar`) becomes the Worker cron trigger minute tick; the wildcard storefront subdomains become Worker routes. Vercel Analytics and Speed Insights are replaced by the first-party beacon; the domain's DNS moves to Cloudflare if it is not there yet, because the Worker's custom domains need it.
