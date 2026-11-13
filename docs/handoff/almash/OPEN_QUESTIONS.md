# Almash open questions

Only decisions that block building. Each has a recommended default; the build proceeds on the default and lists it in the release notes, and every default is a setting or a one-line change later.

1. **Does the almash.ca site need customer accounts, or only enquiries?**
   Default: Enquiries only. The site runs with no Auth or Storage and a REST service only, because its Worker reaches Postgres through the Supabase API (`infra/businesses.conf` still says none: change it to rest, SHARED_TODO row 25), saving about 0.3 GB.

2. **Which existing Quo number is the shared line?**
   Default: The number the Almash Quo workspace already has. The CarmaCars workspace is never touched. The owner confirms it on the one-line tick list in SETUP.md.

3. **Legal entity name and mailing address for email footers and privacy text (CASL needs one per sender).**
   Default: Use the Almash company entity for the site and keep each footer as a setting, filled in at setup; build proceeds with a placeholder that blocks marketing sends until set.

4. **One careers hub at almash.ca/careers, or a careers page on each brand?**
   Default: One hub at almash.ca/careers with a brand tag per role; each brand site links to its filtered list.

5. **Investor portal at group level now or later?**
   Default: Build it in R4 behind a switch that stays off until the owner adds the first investor.
