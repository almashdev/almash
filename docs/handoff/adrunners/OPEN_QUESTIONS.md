# AdRunners open questions

Only decisions that block building. Each has a recommended default; the build proceeds on the default and lists it in the release notes, and every default is a setting or a one-line change later.

1. **Which domain is the AdRunners site on, and is it on Cloudflare yet?**
   Default: Keep the domain the current site uses; move its DNS to Cloudflare at cutover A (one nameserver change by the owner).

2. **How are areas defined?**
   Default: Canada Post forward sortation areas (first three postal characters) grouped into named neighbourhoods, imported from the current repo if it has areas; editable in Admin.

3. **Run cadence and slot capacity per run?**
   Default: One run per area per month; capacity per run and per slot type is a setting, starting from the current site's numbers.

4. **Who prints: a print partner or in house?**
   Default: A print partner handled as a supplier: in R1 staff send the print-ready file from the booking page; the partner portal comes in R4.

5. **Distributors: contractors paid per drop, and do we buy GPS trackers?**
   Default: Contractors paid per drop with photo proof and phone location; no hardware trackers (the tracker relay stays in R7, off).
