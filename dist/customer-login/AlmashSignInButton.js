import { jsx as _jsx } from "react/jsx-runtime";
import { safeNext } from "../security/safe-next.js";
/** "Continue with your Almash account" for a brand's sign-in page. A plain link, so it works before any script loads and is
 *  never prefetched. Import button.css once; it reads the brand's own tokens, or pass the brand's button class. */
export function AlmashSignInButton({ next, className = 'ak-almash', label = 'Continue with your Almash account' }) {
    return _jsx("a", { className: className, href: `/account/almash/start?next=${encodeURIComponent(safeNext(next, '/account'))}`, rel: "nofollow", "data-testid": "almash-sign-in", children: label });
}
