# Almash master spec

What Almash is, the businesses under it, offerings, pricing, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 for the move to the Claude Code project (one project for all businesses, one repo each).

How to use it: this file summarises. The rules with the owner's words, dates and Done when lines are in `docs/owner/requirements.md` (REQ-001 to REQ-052). Each business has its own `docs/owner/master-spec.md` and `docs/owner/requirements.md` in its repo. Build detail: `CLAUDE.md`, `docs/handoff/`, `docs/knowledge-base.md`, `docs/spec/` (hub spec, CarmaCars inventory, kits). Never write account, card or ID numbers, keys or personal details here. Never copy these plans into CarmaCars material (REQ-042).

## 1. What Almash is

Almash Corp is the owner's multi-brand company. This repo holds the parent site (almash.ca: company enquiries, central careers) and the hub (hub.almash.ca: one staff sign-in across every Almash business, the combined admin and staff portal, the shared phone line and the cross-business lead inbox). The hub reads each business only through its internal API. The owner plans to rename the current Almash Corp to its number and form or repurpose a new Almash Corp that owns the servers, domains and store accounts (REQ-003).

| Business | Repo (almashdev) | What it is | Spec |
|---|---|---|---|
| CleanGuys | cleanguys | Exterior property maintenance in the GTA, done by subcontractor companies; white-label partner sites | its master-spec.md |
| Zillions | zillions | Custom merch platform; print shops fulfil; white-label stores (zillions.ink) | its master-spec.md |
| Ajar | ajar | P2P marketplace to rent anything (ajar.rent), platform only | its master-spec.md |
| BuyBack Program | buybackprogram.ca | Used phone, tablet and laptop buyback | its master-spec.md |
| Boook | boook.ca | Property rental and rental management | its master-spec.md |
| AdRunners | adrunners | Flyer and door-hanger ad slots in the GTA | its master-spec.md |
| TokenRocket | tokenrocket.ca | Web3 launch and growth services, paid in crypto, no phone line | its master-spec.md |
| PiggyBank | piggybank | Crypto card; kept fully separate from Almash (own server and accounts), never named on almash.ca | its master-spec.md |
| Boat rental | none yet | Planned new site (owner Nov 5) | REQ-041 |

CarmaCars is a separate company with its own accounts. The hub reads it through its API with a read-only key and sends nothing back (REQ-005, REQ-018).

## 2. Offerings and pricing

- almash.ca takes company enquiries and hosts the central careers page; it has no payments and no customer accounts (OPEN_QUESTIONS 1 default).
- Each business's offerings and prices are in its own master spec. Every price is a setting, never a constant.
- Almash hires for an executive assistant, customer service and operations role (US$500 a month) and for sales (REQ-024).

## 3. Roles and portals

- Almash Admin (owner): every business in one place: one approval queue (socials, refunds, payouts, quotes, applications, reviews), earnings per business and combined, leads, live visitors, customer search, alerts and To dos, one sign-in and one digest (REQ-038).
- Per-business Admin and staff functions (Sales, Service, Finance, Field or Operations, plus each business's own roles), signed in through the hub with single sign-on.
- Careers applicants: one central careers page fed by every business (REQ-024).
- One hub staff app for every Almash brand, plus each business's own app (REQ-003, REQ-021, REQ-044).

## 4. Workflows

- Shared phone line: all Almash businesses except TokenRocket (and PiggyBank) share one Quo number; staff greet with their own name only; callers are routed by which business database they are in; one thread per number; STOP opts out of marketing from every business; no recording notice (REQ-011, CLAUDE.md).
- Leads: every business's leads arrive in the hub inbox; marketing consent is per business.
- Porting: every CarmaCars upgrade and fix is copied into each build (code and tests), changing only names, branding, words and data, with a ledger line per feature in each repo's docs/almash-port (REQ-001, REQ-002, REQ-033).
- Social: a monthly content calendar per brand, approved by staff before anything posts (REQ-008).

## 5. Integrations and accounts

| Service | Use | State |
|---|---|---|
| Almash OVH server | Every Almash app in its own container behind Caddy, Postgres, storage, scheduler, CI runner | Bought; deployments not live (REQ-004, REQ-019, REQ-023, REQ-036) |
| Cloudflare (Almash account) | DNS, proxy, WAF | tokenrocket.ca to re-add (REQ-034) |
| GitHub (almashdev) | Source of truth for code and database | Repos private; branch docs-master-spec in each |
| Amazon SES | All email incl. server alerts; Resend for marketing only | Account exists (REQ-019) |
| Quo | Shared line owned by the hub; separate from the CarmaCars Quo account | REQ-011, REQ-018 |
| Card processor | Stripe and Helcim are out; still to be chosen | REQ-039 |
| Apple and Google developer accounts | Almash Corp as seller for every Almash build | REQ-003, REQ-040 |
| Server AI | Chat and auto-replies; Gemini only for images | REQ-045 |
| Vercel, Supabase cloud | Not used; to remove | REQ-019 |

## 6. The owner's rules (summary; full wording in the REQs)

- Copy CarmaCars code, never rebuild from scratch: "For the Almash builds, just copy the relevant code. Don't build from scratch." (Nov 28; REQ-001).
- Same infrastructure as CarmaCars: "No supabase or vercel" (Nov 28; REQ-019).
- SEO pages for every business using the CarmaCars spec as the template (Nov 30; REQ-043, REQ-012, REQ-031).
- Apps for every business, launched and ranking high: "you're supposed to be launching it for each Almash business." (Dec 4; REQ-021, REQ-044).
- All builds live with the full setup checklist, owner clicks taken to the last step (REQ-022, REQ-039, REQ-045).
- The owner's name never public: "It shouldn't be anywhere public at all. That's unacceptable." (Nov 29; REQ-026).
- Every email in the business's own branding (REQ-009).
- PiggyBank separate and lowest priority (REQ-006, REQ-007).
- Separate accounts from CarmaCars; Almash browser work in the Almash Chrome profile (REQ-018, REQ-027).
- Usage and process: one combined CI per release, cheaper model for routine work, fixes ship as hotfixes, push without asking (REQ-015).
- Nothing lives only in chat (Dec 2; REQ-051).

## 7. What is done

Built and checked locally in each brand repo (see each master spec); the rebuilt apps became main on Nov 28 with the Nov 28 CarmaCars hotfixes ported as checklists. The hub has sign-in, portal, shared phone line, hiring with careers roles and texts for the businesses (docs/knowledge-base.md). No REQ is marked done yet: nothing is deployed on the Almash server, so nothing is checked live.

## Platform status (REQ-041, checked Dec 23)

| Ask | State |
|---|---|
| Boat rental site | Not started as its own site. Boook sends boat and jet ski guests to a partner link (REQ-026). |
| Property rental on boook.ca | Built and live. |
| P2P rental on ajar.rent | Built and live. |
| zillions.ink rebuild | Built and live, with print shop logins (/shop). |
| cleanguys.ca rebuild | Built and live, with subcontractor logins (/subcontractor). |
| Almash connects every backend | Staff and Admin: one sign-in through the hub. Customers: a separate login on each site. |
| Own database per build | Yes, one per business (infra/businesses.conf). |
| White-label | CleanGuys partner sites (/wl) and Zillions stores are built. Free and paid tiers for sales staff and owners are not: insurance, payment and partner agreement choices come first. |
| PiggyBank | Lowest priority, its own server and accounts. |

## 8. What is open, in order

1. Server live and every build deployed through Cloudflare (REQ-004, REQ-019, REQ-023, REQ-045).
2. Ports of every CarmaCars release and hotfix since Nov 28 (REQ-001, REQ-033).
3. Admin portal, database and email for the simple sites (REQ-032).
4. SEO pages from the CarmaCars template and the SEO, AEO and GEO audit (REQ-043, REQ-012, REQ-031).
5. Apps launched on both stores (REQ-044).
6. The hub doing every admin function (REQ-038), central careers (REQ-024), shared staff tools (REQ-046).
7. Growth, investor portals, self-heal (REQ-047 to REQ-049), notification registry and audit (REQ-030, REQ-035).
8. Later: AI agents for VA roles (REQ-017, REQ-050), white-label tiers and new sites (REQ-041), PiggyBank (REQ-007).

## 9. Known bugs and gaps

- Nothing is deployed on the Almash server; the old Vercel sites may still be live until cutover (REQ-019).
- tokenrocket.ca is off Cloudflare (nameservers never changed) (REQ-034).
- PiggyBank rows, careers feed and mentions still to remove from the almash.ca site (REQ-006).
- The Zillions Shopify Admin token in branch history must be rotated before go-live (REQ-010).
- The admin dashboard of the earlier shared backend stalled on session timeouts (superseded by the hub).
- REQ-015 has an open question for the owner: at most 3 helpers, or 4 or 5 at once (his later rule, Nov 20, allows 4 or 5).
- Waiting on the owner: domains to register or point (adrunners.ca, boook.ca, buybackprogram.ca, tokenrocket.ca nameservers), the card processor, Apple and Google enrolment clicks.
