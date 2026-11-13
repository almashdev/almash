# TokenRocket: what the existing repo already does

Snapshot read file by file: `almashdev/tokenrocket.ca` at commit `d096eb11`. Nothing here is thrown away without a reason; BUILD_PLAN.md marks every row "Exists: keep", "Exists: upgrade (...)", "Copy from CarmaCars" or "New" against this file.

## Stack and versions

- Next.js 16.0.10 (App Router), React 19.2.0, TypeScript 5, Tailwind CSS 4.1 (`@tailwindcss/postcss`), `tw-animate-css`, `tailwindcss-animate`. Built and synced by v0 (README links the v0 chat and a Vercel project). npm (`package-lock.json`). Package name `my-v0-project`.
- Libraries actually used: `framer-motion` 12.23.26 (section reveals, mobile menu), `gsap` 3.14.2 (rocket timeline), `lucide-react`, `resend` 6.9.4, `@vercel/analytics` 1.3.1, `@vercel/speed-insights` 2, shadcn `Button`, `Input`, `Label`. The rest of `package.json` (recharts, cmdk, embla, vaul, react-hook-form, zod, sonner, react-day-picker, input-otp, next-themes, `@emotion/is-prop-valid` pinned to `latest`) is the v0 starter and unused.
- Fonts: `next/font/google` Space Grotesk (300 to 700) and Space Mono (400, 700), self-hosted at build.
- `next.config.mjs`: `typescript.ignoreBuildErrors: true`, `images.unoptimized: true`.
- Hosting: Vercel. No database, no auth, no cron.

## Pages and routes

| Route | What it does |
|---|---|
| `/` | The whole site, one client page (`"use client"`), scroll-snap sections: hero (`#hero`), services (`#services`), process (`#process`), results (`#results`), about (`#about`), contact (`#contact`), footer. A fixed star field gets denser per section; a GSAP rocket (`components/rocket-svg.tsx`, `rocket-controller.tsx`) comes apart part by part as the visitor scrolls (fixed on the left on desktop, small in the corner on mobile). |
| `POST /api/contact` | Sends the enquiry by Resend from a `noreply@` address at the brand domain to one person's mailbox at the brand domain (hard-coded), reply-to the visitor. No validation, no storage. |
| `app/icon.svg`, `public/icon.svg`, `public/apple-icon.png` | Favicons (red rocket with "TR"). |

No `sitemap.xml`, no `robots.txt`, no 404 page, no legal pages, no blog. `metadata.openGraph.images` points at `/images/og-image.png`, which does not exist (broken share image).

Unused: `components/ui/*` except button, input, label; `components/theme-provider.tsx`; `hooks/*`; `styles/globals.css`; `public/placeholder*`.

## Forms and where submissions go

| Form | Fields | Goes to |
|---|---|---|
| Contact ("Start a Project") | name*, email*, project name*, project stage* (idea, pre-launch, live), budget* (10k-25k, 25k-50k, 50k-100k, 100k+, in USD by implication), timeline, message | `POST /api/contact`: plain-text email via Resend. Nothing is stored; if Resend fails the lead is lost. Button shows sent or error. |

No bot protection, no rate limit, no consent, no confirmation email to the visitor, no CRM.

## Data, backends and env var names

- All content is hard-coded in the section components.
- Env var names: `RESEND_API_KEY` (read in `app/api/contact/route.ts`). The recipient address is a constant in the code, not an env var.

## Integrations

Resend, Vercel Analytics, Vercel Speed Insights, a Telegram link (an Almash Telegram handle, used in the footer, contact section and the Organization JSON-LD `sameAs`).

## Content worth keeping

- **Services** (six, with description and outcome): Token Launch Strategy (tokenomics to TGE), Community Growth (Discord and Telegram), KOL & Influencer Distribution, Zealy & Galxe Campaigns (quest campaigns), Crypto Marketing Campaigns (multi-channel), Post-Launch Retention.
- **Process**: Discovery, Strategy, Execution, Scale (one line each), "Four Steps. One Trajectory."
- Hero: "Launch Your Crypto Project Into Orbit", "Marketing, community growth, and launch strategy for Web3 projects. No fluff. No guesswork." Tag "Web3 Growth Agency".
- About: three paragraphs (crypto-native team since 2017, "No vanity metrics. No empty promises.").
- Contact form fields, budget bands and stages (they become the enquiry form and lead fields).
- Results stats: 10m+ community members, 150k+ users acquired, 250+ launches executed, 20+ team members. **Keep only with proof** (see quality note 4).
- SEO: title "TokenRocket | Web3 Growth Agency", description, keyword list, Organization + WebSite + ItemList (services) JSON-LD, `en_CA`, canonical, googleBot max-snippet settings, domain `tokenrocket.ca`.
- Brand: logo `public/images/logo-tr-205.png` (172 KB), rocket mark (`app/icon.svg`: reds `#cc1a00`, `#aa1400`, `#8b0000` on `#0d0d0d`), rocket SVG parts and the scroll-driven take-apart animation, star field, Space Grotesk + Space Mono, dark background `#020408` to `#0a1628`, red glow `rgba(220,38,38,...)`. Note: the nav bar is white on a dark site.
- Public URLs to keep: `/` and the anchors `#services`, `#process`, `#results`, `#about`, `#contact`.

## Quality notes (bugs, security, SEO, speed)

1. **Personal mailbox hard-coded** as the enquiry recipient in `app/api/contact/route.ts`: move it to settings (desk alias such as projects@), never in code.
2. Contact route: no input validation or length limits, no bot check, no rate limit; `projectName` goes into the email subject unchecked (header content from the visitor). Anyone can make the site send email.
3. Leads are not stored anywhere; a Resend outage loses them.
4. **Results stats are unproven marketing claims** (users, launches, team size). Under the Competition Act these need proof on file; the port keeps them as settings with a "source" note and hides any without one.
5. Broken OG image path; no sitemap, robots, 404 or legal pages (privacy policy is required before collecting emails and consent).
6. Whole home page is a client component; GSAP and framer-motion both load on first paint. Load GSAP by dynamic import and respect `prefers-reduced-motion`.
7. `typescript.ignoreBuildErrors: true`; `@emotion/is-prop-valid: latest` (unpinned).
8. `.gitignore` ignores `next-env.d.ts` and all `.env*` (fine). No secrets committed.
9. Crypto services: no compliance copy (not financial advice, no token sales by TokenRocket, refused regions). Needed before the site takes enquiries at scale (OPEN_QUESTIONS 3).

## Keep, upgrade, replace

| Existing piece | Decision |
|---|---|
| Home page copy, sections, anchors, look (rocket, stars, fonts, colours) | Keep. Move into the `(site)` route group as a server page with the animated parts as client islands. |
| Six services | Keep; each becomes a service page (`/services/<slug>`) from the services table, the home cards link to them. |
| Contact form | Upgrade: same fields and copy, posts to the app's capture endpoint (lead + enquiry in the TokenRocket DB, Turnstile, consent, confirmation email), then the hub contract. |
| Resend direct send | Replace with the outbox (SES with the Resend fallback). |
| Results stats | Keep as settings with proof; hidden without proof. |
| Telegram link | Keep; the handle comes from settings. |
| Vercel analytics, unused shadcn files and hooks, v0 README | Remove. |

## Hosting cutover (owner rule 2026-11-13)

The site runs on Vercel today. No Vercel in the target: the cutover is "move from Vercel to the Cloudflare Worker (OpenNext, as CarmaCars), then delete the Vercel project". Remove every `@vercel/*` package and `vercel.json` while importing the code. Vercel Analytics and Speed Insights are replaced by the first-party beacon; the domain's DNS moves to Cloudflare if it is not there yet, because the Worker's custom domains need it.
