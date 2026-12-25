# Kit 0.62.1: the photos of a business's own website (REQ-129)

Owner, Dec 25: real pictures from each business's own website, on Ajar and Boook, "all the photos that they have".

- `supply/site-photo` finds the photos on the pages about what a business rents: the picture the page names, its product data and the pictures on the page. Only addresses are kept, no copy.
- Left out: logos, icons, maps, stock libraries, marketplaces and social sites, pictures whose name or description says that they show people, and sights nearby.
- A site's no is kept: robots.txt (also of the photo's own host), `noimageindex`, terms that forbid the use of its pictures, and a host that does not serve its photos to our page. Our requests say which site asks.
- `readSite(url, kind, { site })` answers `photos` (up to 30) and `photosUrl`. The feed item has `photo_from` with the credit and the link; without it, photos must be on the home site as before.
- The Boook job saves the photos and prints counts only. Boook needs its migration 0170 before this job runs.

Known limit: a photo of people whose file name and description do not say so is not recognised. The business can remove its photos with one click.

- A website that several businesses share (a booking portal, a chain): `readSite(url, kind, { shared: true })` reads the listed page only and never takes the portal's email, prices or other photos. Found live on Dec 25: 13 chalets of one portal showed its price.
