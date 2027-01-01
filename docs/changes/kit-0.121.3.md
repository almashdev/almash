# Kit 0.121.3: the home page of an iPhone app knows who is signed in (REQ-120)

- Found in Ajar's films (Jan 1): a signed-in lister with a request waiting saw the visitor's home page, "Rent it nearby", and nothing that waits for them. Every other page was right.
- Cause: the app asked for the home page as `/v/`. Next.js answers an address that ends in "/" with a redirect, and an iPhone follows a redirect without the sign-in. Android and a browser keep it on the same site, so no check there could show it. Sending a form from the home page lost the sign-in in the same way.
- Fix in one place: `createClient` (`src/native-app/api-core.ts`) never asks for an address that ends in "/". The list of pages that open with no signal still works when a brand names the home page "/v/" in it.
- Who needs it: every brand whose app has its home page at "/". No step but the new tag in the app's folder.
