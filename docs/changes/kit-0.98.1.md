# Kit 0.98.1: a page title never cuts the name of a place (REQ-134)

**Fault.** Where no wording fitted 60 characters, `placeTitle` cut the name of the place: "Saint-Leon-le-Grand near Amqui" and
"Saint-Leon-le-Grand near Louiseville" both became "Saint-Leon-le-Grand", and a town known by its position lost it. On long titles about
1 page in 70 shared its title with another place.

**Fix.** Such a title now runs past 60 characters with the whole name. Search results cut what they do not show; two pages with one title
are worse. Titles that fit are the same as before.

**A brand** takes this version. A test that says "never over 60" for pages about a place now fails on those few: let it accept them, and
check that no two titles are the same.
