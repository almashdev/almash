# Zillions open questions

Only decisions that block building. Each has a recommended default; the build proceeds on the default and lists it in the release notes, and every default is a setting or a one-line change later.

1. **Which domain goes live: zillions.ink now, or wait for zillions.ca?**
   Default: Go live on zillions.ink. The origin is one setting, so a later move is a setting change plus 301 redirects and a Search Console change of address.

2. **Shopify: keep it in parallel, or make the own database the source of truth from R1?**
   Default: Own database from R1. Import products and customers once, keep Shopify read-only until cutover B passes, then cancel it.

3. **Supplier payouts: keep the existing Stripe Connect setup, or pay from statements like CarmaCars?**
   Default: Keep Stripe Connect for the money movement and add CarmaCars statements on top, so suppliers see the same numbers they are paid.

4. **White-label pricing: free `<brand>` subdomain and a paid custom domain?**
   Default: Free subdomain on the main domain; custom domain as a paid upgrade with the monthly fee as a setting (starts at 0 until the owner sets it).

5. **Where does Zillions ship and charge tax?**
   Default: Canada only at launch; GST/HST/PST by ship-to province from a tax rules table; other countries added as rows later.
