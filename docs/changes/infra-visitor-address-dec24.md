# Every service behind a site gets the visitor's address (REQ-116)

`almash_common` in the router's Caddyfile now sets it once for the sites and their api names. Before, each proxy line set it for itself. `infra/tests/visitor-address.sh` checks it.
