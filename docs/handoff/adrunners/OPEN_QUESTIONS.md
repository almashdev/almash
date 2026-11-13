# AdRunners open questions

Only decisions that block building. Each has a recommended default; the build proceeds on the default and lists it in the release notes, and every default is a setting or a one-line change later.

1. **Which domain is the AdRunners site on, and is it on Cloudflare yet?**
   Default: `adrunners.ca` (the existing code uses it for canonical URLs, sitemap and email); move its DNS to Cloudflare at cutover A, which moves the site from Vercel to the Cloudflare Worker (one nameserver change by the owner; the Worker custom domains need Cloudflare DNS).

2. **How are areas defined?**
   Default: Canada Post forward sortation areas (first three postal characters) grouped into named neighbourhoods; the current repo has 5 named areas (Mississauga, Oakville, Etobicoke, Brampton, Burlington, EXISTING.md) which become the first five groups with their area multipliers; editable in Admin.

3. **Run cadence and slot capacity per run?**
   Default: One run per area per month; capacity per run and per slot type is a setting, starting from the current site's numbers.

4. **Who prints: a print partner or in house?**
   Default: A print partner handled as a supplier: in R1 staff send the print-ready file from the booking page; the partner portal comes in R4.

5. **Distributors: contractors paid per drop, and do we buy GPS trackers?**
   Default: Contractors paid per drop with photo proof and phone location; no hardware trackers (the tracker relay stays in R7, off).

6. **Which developer account publishes the iOS and Android apps?**
   Default: Almash Corp's Apple Developer Program and Google Play Console organisation accounts (one D-U-N-S number, one yearly Apple fee for all Almash brand apps). The App Store shows the legal entity name as seller; Google Play shows "AdRunners" as developer name.

7. **Which phone number is right?**
   Default: the shared Almash line from the hub. The number hard-coded in the existing site does not match it (one digit differs, EXISTING.md quality note 7); settings take the hub's number and the old one is not used.
