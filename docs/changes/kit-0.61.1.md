# Kit 0.61.1: pages that never reload in a loop, and readable text on very large screens

- `client-error/recover.ts` and `client-error/StaleGuard.tsx`, one copy for every brand. Before, a page that kept failing reloaded itself every minute, without end where the browser keeps no session storage, and an error in the background reloaded a page somebody was using. Now only the error page reloads, once in 10 minutes. Anywhere else a line says the site was just updated, with a Refresh button.
- `ui/tokens.css`: over about 2300 px wide the root text size grows with the screen, up to 24 px.
- Server: `server-dns` has the action `email-text`: Cloudflare stops rewriting email addresses in the pages, which drew each page twice. `apply` does it too.

**A brand adopts it:** install 0.61.1; in the root layout use `StaleGuard` from `@almash/kit/client-error/StaleGuard`; in `error.tsx` use `recoverInBrowser` from `@almash/kit/client-error`; where `reloadIfStale` was called use `tellIfStale`; delete `src/lib/client-error/recover.ts` and its guard. A brand that does not import `ui/tokens.css` copies the one rule for large screens, and gives its page column a width in rem, not px.

Tests: `packages/kit/src/client-error/recover.test.ts` (moved from the hub). Rollback: the previous version.
