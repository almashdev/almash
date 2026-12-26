import { isCrawler } from "./bot-shield.js";
/** Whether a write was sent by a browser from a page of the same site: headers a page cannot set itself, and no script or
 *  crawler by name. The stand-in for the bot check while a site has no Turnstile key, beside the hidden field and the rate
 *  limit, so a missing key never closes the forms to customers. A script can still imitate it: it is not a bot check. */
export function fromOwnPage(headers) {
    const h = (n) => headers.get(n) ?? '';
    const ua = h('user-agent');
    if (!/^Mozilla\/5\.0 /.test(ua) || /headless/i.test(ua) || isCrawler(ua.replace(/cubot/gi, '')) || !h('accept-language'))
        return false;
    let from = '';
    try {
        from = new URL(h('origin')).host;
    }
    catch {
        return false;
    }
    const site = h('sec-fetch-site');
    return from === (h('x-forwarded-host') || h('host')) && (site === '' || site === 'same-origin');
}
