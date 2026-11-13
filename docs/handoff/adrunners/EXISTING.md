# AdRunners: what the existing repo already does

Snapshot read file by file: `almashdev/adrunners` at commit `404e2368`. Nothing here is thrown away without a reason; BUILD_PLAN.md marks every row "Exists: keep", "Exists: upgrade (...)", "Copy from CarmaCars" or "New" against this file.

## Stack and versions

- Next.js 16.1.6 (App Router), React 19.2.4, TypeScript 5.7.3, Tailwind CSS 4.2 (`@tailwindcss/postcss`), `tw-animate-css`. Built and synced by v0 (README links the v0 project; `.gitignore` lists v0 runtime files). npm (`package-lock.json`). Package name is still `my-project`.
- Libraries actually used by the site: `lucide-react` (2 icons), `date-fns` (blog dates), `resend` 4 (unused routes), `@vercel/analytics` 1.6.1, `@vercel/speed-insights` 2. Everything else in `package.json` (about 40 Radix packages, recharts, cmdk, embla, vaul, react-hook-form, zod, sonner, react-day-picker, input-otp, next-themes) is the v0 shadcn starter and is imported by no page.
- Fonts: `next/font/google` Plus Jakarta Sans (600/700/800, display) and Inter (400/500/600, body), self-hosted at build.
- `next.config.mjs`: `typescript.ignoreBuildErrors: true`, `images.unoptimized: true`.
- Hosting: Vercel (analytics and speed insights components in the root layout). No database, no auth, no cron.

## Pages and routes

| Route | What it does |
|---|---|
| `/` | One long landing page: Navbar (scroll progress bar, mobile drawer), Hero (mouse-follow glow, 4 stats: 50K+ doors per campaign, 1:1 industry exclusivity, GTA coverage, 2-in-1 print + distribute), ValueStrip (marquee), HowItWorks (4 steps), WhyAdRunners (4 features + industry exclusivity card), Areas (5 area cards + "More areas"), Calculator (instant estimate), WebSupport (landing-page add-on), ContactForm, FinalCTA, Footer. |
| `/areas/[slug]` | Static area pages for `mississauga`, `oakville`, `etobicoke`, `brampton`, `burlington` (`generateStaticParams` from `lib/areas.ts`): AreaHero (headline, intro), HowItWorks, WhyAdRunners, FinalCTA. Own title, description and canonical per area. Unknown slug is 404. |
| `/contact` | ContactForm in "extended" mode (adds "what to expect" list). |
| `/blog` | Server page, ISR 1 hour: lists posts fetched from the Almash hub blog API (`GET https://almash.ca/api/blogs?source=adrunners`). Empty state when none. |
| `/blog/[slug]` | Server page, ISR 1 hour: one post from the same API (`&slug=`), renders `content_html` with `dangerouslySetInnerHTML`; OG and Twitter tags from the post. |
| `/sitemap.xml` (`app/sitemap.ts`) | Home, `/contact`, `/blog`, the 5 area pages. `lastModified: new Date()` on every build. Blog posts are not listed. |
| `/robots.txt` (`app/robots.ts`) | Allow all, sitemap link. |
| `POST /api/contact` | Resend email "New Campaign Inquiry" to `CONTACT_EMAIL`. **Dead code**: no component calls it. |
| `POST /api/send-estimate` | Resend email "New Estimate Inquiry" with the calculator configuration. **Dead code**: no component calls it. |

Unused files: `content/blog/example-post.mdx` (no MDX package; the blog reads the hub API), `hooks/useMouseGlow.ts`, `hooks/useCounter.ts`, `hooks/use-toast.ts`, `hooks/use-mobile.ts`, `components/theme-provider.tsx`, the whole `components/ui/` folder (57 shadcn files), `styles/globals.css` (v0 default, not imported), `public/placeholder*`.

## Forms and where submissions go

| Form | Fields | Goes to |
|---|---|---|
| ContactForm (home and `/contact`) | name*, business name*, email*, phone, service* (Door Hanger Printing + Distribution / Printing Only / Distribution Only / Campaign Landing Page / Not Sure), message | Browser `POST https://almash.ca/api/contact` with `source: 'adrunners'`, `inquiry`, `form_data {businessName, service}` (the shared Almash backend, cross-origin). |
| EstimateModal (from Calculator) | name*, business name*, email*, phone + the whole calculator configuration and prices | Same hub endpoint, `inquiry: "Estimate inquiry - <tab>"`, `form_data` = business name + configuration. |

No bot protection (no Turnstile, no honeypot, no rate limit), no consent capture, no confirmation email to the advertiser, no record in an AdRunners database.

## Data, backends and env var names

- Data is hard-coded in TypeScript: `lib/areas.ts` (5 areas: slug, name, icon, headline, intro, meta title, meta description), `lib/pricing.ts` (rate tables), the area list again in `components/Areas.tsx`, `components/Calculator.tsx` and `app/sitemap.ts` (four copies of the same list).
- Backends: the Almash hub (`almash.ca/api/contact`, `almash.ca/api/blogs`). Resend (only in the dead routes).
- Env var names: `RESEND_API_KEY`, `CONTACT_EMAIL` (`.env.example`; only the dead routes read them).

## Integrations

Resend (unused), Vercel Analytics, Vercel Speed Insights, the Almash hub contact and blog endpoints, `tel:` and `wa.me` links, `mailto:`.

## Content worth keeping (move into the database or settings, keep the words)

- **Pricing model** (`lib/pricing.ts`), the core of the business:
  - Print, per piece by size: 4x7 $0.06, 4x9 $0.075, 4x11 $0.09, 5.5x8.5 $0.11.
  - Colour multiplier: Full Colour 1.00, One Side Colour 0.82, Black & White 0.60. Sides: Single 1.00, Double 1.55.
  - Paper add per piece: Standard 0, Heavy Stock (16pt) +$0.008, Premium (18pt) +$0.014.
  - Quantity breaks (qty at or above): 500 x1.00, 1,000 x0.88, 2,500 x0.80, 5,000 x0.74, 10,000 x0.68, 25,000 x0.62. Calculator range 500 to 25,000, step 500.
  - Distribution: $0.08 per door x average area multiplier (Mississauga 1.00, Oakville 1.05, Etobicoke 1.00, Brampton 0.97, Burlington 1.08) x frequency (One-Time 1, Monthly 4 drops 3.6, Bi-Weekly 8 drops 6.8).
  - Bundle (print + distribution) discount 10%. Prices rounded to whole dollars. "Estimates are approximate. Final pricing confirmed after consultation."
  - Calculator defaults: tab Bundle Both, 4x9, Full Colour, Double Sided, Standard, 2,500 printed and distributed, Mississauga, One-Time.
- **Industry exclusivity** rule (the main selling point): one business per industry per shared campaign drop in a zone; "Spots fill fast"; CTA "Lock In Your Spot".
- **Area copy** for the 5 areas (headline, intro naming neighbourhoods, meta title and description).
- How it works (4 steps), Why AdRunners (4 features), value strip (6 items), hero copy and stats, final CTA, landing-page add-on copy (4 bullets: single-page campaign pages, contact forms and call tracking, mobile pages for hanger QR scans, no long contracts).
- Service list used by the contact form (5 options), "reply within 1 business day" promise.
- Brand: logo SVGs (`logo.svg`, `logo-white.svg`, `adrunners.svg`, `adrunners white.svg`), icons, colours (`--orange` is actually blue `#2B92D9`, dark `#1B7AB8`, light `#E6F3FA`; black `#0d0d0d`, cream `#f5f3ee`, mid `#6b6660`), Plus Jakarta Sans + Inter, button shimmer and fade-up motion classes in `app/globals.css`.
- SEO: title "AdRunners | Door Hanger Printing & Distribution in the GTA", description, keyword list, LocalBusiness JSON-LD (service types: door hanger printing, door hanger distribution, flyer distribution, direct mail marketing; areas served), `en-CA`, canonical URLs, domain `adrunners.ca`.
- Public URLs to keep: `/`, `/contact`, `/blog`, `/blog/<slug>`, `/areas/<slug>` (5), anchors `#how-it-works`, `#why-adrunners`, `#areas`, `#calculator`, `#contact`.

## Quality notes (bugs, security, SEO, speed)

1. **Unescaped HTML in emails** (`app/api/contact/route.ts`, `app/api/send-estimate/route.ts`): every form value goes into the HTML body as is. Dead today; do not revive it. The port uses kit email templates with escaping.
2. **Blog renders remote HTML unsanitised** (`app/blog/[slug]/page.tsx`): whatever the hub API returns runs in the AdRunners origin. Sanitise on the server (allow-list) when the blog moves to Guides.
3. Blog slug is put into the API URL without encoding.
4. Forms have no spam protection and post cross-origin to another site; failures show the raw server error text.
5. `typescript.ignoreBuildErrors: true` hides type errors; the port turns it off.
6. **Images**: `public/` holds four PNGs of 1.8 MB, 4.8 MB, 5.4 MB and 150 KB with spaces in their names; none is referenced by the code. Do not ship them; export web-size logos.
7. The shared business phone/WhatsApp number is hard-coded in 4 places (JSON-LD, ContactForm twice, Footer) and the sales address in 3. It does not match the Almash shared line on the owner's records (one digit differs): confirm the number before it goes into settings.
8. Copyright year hard-coded "© 2025". Sitemap `lastModified` is the build time, not the content date. Blog posts missing from the sitemap. No OG image. No 404 page of its own. No privacy policy or terms page (needed before any consent or payment).
9. Area list duplicated in four files; the calculator and the area pages can drift.
10. Whole page is client components for animations; acceptable size, but the unused shadcn kit and 40 dependencies slow installs and audits.
11. No secrets in the repo (only `.env.example` with names).

## Keep, upgrade, replace

| Existing piece | Decision |
|---|---|
| Pages, copy, URLs, look (colours, fonts, logos, motion) | Keep. Move into the `(site)` route group; rename the `orange` tokens to `brand`. |
| Area pages `/areas/<slug>` | Keep URLs and copy; generate from the areas table (Places gazetteer) so new areas need no code. |
| Calculator + pricing tables | Keep the maths and every number; tables become settings rows (rate cards), the calculator reads them, the estimate is saved on the slot request. |
| Estimate modal and contact form | Upgrade: post to this app's own capture endpoint (lead + slot request in the AdRunners DB, Turnstile, consent), then the hub contract; same fields and copy. |
| Blog via hub API | Keep URLs; serve from the business's own Guides (sanitised) and keep reading the hub feed until the guides are moved. |
| Industry exclusivity | Keep as a database rule (one advertiser per industry per run per zone), not only copy. |
| Landing-page add-on | Keep as a sellable add-on on the slot booking. |
| Dead Resend routes, MDX example, shadcn starter, unused hooks and PNGs, Vercel analytics | Remove; replaced by the outbox, Guides, kit UI, first-party beacon. |
| `ignoreBuildErrors`, `unoptimized` images | Turn type errors on; keep the image optimizer closed (inventory row "Image optimizer path closed"). |

## Hosting cutover (owner rule 2026-11-13)

The site runs on Vercel today. No Vercel in the target: the cutover is "move from Vercel to the Cloudflare Worker (OpenNext, as CarmaCars), then delete the Vercel project". Remove every `@vercel/*` package and `vercel.json` while importing the code. Vercel Analytics and Speed Insights are replaced by the first-party beacon; the domain's DNS moves to Cloudflare if it is not there yet, because the Worker's custom domains need it.
