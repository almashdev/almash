# Kit 0.73.0: a business claims its page (REQ-103, REQ-112)

- **`claim`, `sql/claim.sql.tmpl`.** A business claims the page made for it from public data. Automatic proof: the address its own website publishes, or an address at its own whole domain. Everything else goes to staff. A changed website, an undone claim and a refusal end automatic proof. Needs `supply` website reading (`sure`). Steps: src/claim/README.md.
- **`supply`.** The website reader says whether it is sure that the business wrote the address itself (`emailSure`), and `ownSite` keeps the path and the query of an address. The server jobs in `infra/jobs` use the same code: they go live with the kit merge, so merge this before a brand publishes its claim migration.
- **`chat/link`.** The staff inbox opens the chat an alert links to (`?c=<id>`). Before, it opened the list.
- **`alerts/seen`.** The page an alert points at reads it once the page has settled (about a second after the first load). Before, the refresh could come while the page was still starting, and a file chosen in that moment was lost.

The 0.72.0 tag was published without the claim module. A brand that takes claims needs 0.73.0 or newer.
