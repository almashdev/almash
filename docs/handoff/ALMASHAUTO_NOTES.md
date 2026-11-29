# Almash Auto: what to keep from the old repo

Old repo `almashauto` at `f97e3b1` (v0 Next.js 16 one-pager: hero, fleet, how it works, why us, about, contact form to `almash.ca/api/contact` with `source: almashauto`, `/blog` from `almash.ca/api/blogs?source=almashauto`). The live domain now shows only a "moved to CarmaCars" page. Worth keeping:

1. **Fleet photos** `public/images/*.jpg` (11 files, about 1.4 MB: AMG GTC, C43 sedan and convertible, C43 2019, C300, CLA250, CLA45, A220, 560SL, hero, about). Use them on the matching CarmaCars car pages if those cars are listed there, else archive with the brand assets.
2. **Fleet data** `lib/fleet-data.ts`: 9 Mercedes entries (name, year, category, one-line description, "Contact for pricing"). The descriptions are usable listing copy.
3. **Logos** `public/images/logos/{Logo.png,Logo_H-02.png}` and favicons: keep in the Almash brand archive (Almash Auto is still the Turo/RideAlike host brand).
4. **SEO**: keep the 301 from every old URL (`/`, `/blog`, `/blog/<slug>`) to the CarmaCars equivalents (home, Mercedes or luxury rental pages, blog) rather than one blanket redirect; old keywords ("Mercedes rental Toronto", "AMG rental Toronto", "luxury car rental Toronto/GTA") are worth a CarmaCars Mercedes/luxury page family. Remove the old site from Search Console only after the redirects are verified.
5. **Blog posts** in the hub under `source=almashauto`: re-home any with traffic on CarmaCars (same text, canonical moved, 301 from the old slug); retire the rest.
6. **Copy**: "Not a mixed fleet, every car is a Mercedes", "No marketplace, no middlemen", "pickup or GTA delivery" lines; reuse only where true for CarmaCars.
7. **Socials** linked in JSON-LD (Instagram and TikTok `almashauto`): point bios to CarmaCars or keep for the host brand.
8. Code: nothing to keep (stock v0 + shadcn; CarmaCars already does all of it better). Note: the code's canonical/sitemap domain is `almashauto.ca`, not `.com`; check which domain carries the move page and redirect both.
