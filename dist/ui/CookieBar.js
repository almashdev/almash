'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cookieMode, cookieSeconds, SCROLL_CLOSE_PX } from "./cookie-bar-logic.js";
/**
 * The one cookie bar for every Almash brand (REQ-096, owner Dec 7: "OK is easier to click than opt-out, it stays open too
 * long, it is too big"). A compact bar at the foot, OK as the main button and "needed only" as a small link, both always
 * visible. It never lingers: a notice region closes it on scroll, on a new page or after a few seconds (consent was
 * recorded when it showed); an ask-first region shrinks it to a small "Cookies" chip after 8 seconds, with no consent assumed.
 */
export function CookieBar(p) {
    const [shown, setShown] = useState(false);
    const [chip, setChip] = useState(false);
    const notice = useRef(false);
    const path = usePathname() ?? '/';
    const first = useRef(path);
    const hidden = p.hideOn?.test(path) ?? false;
    const mode = cookieMode(p.region, p.noticeRegions);
    useEffect(() => {
        if (!p.decided()) {
            if (mode === 'notice') {
                notice.current = true;
                p.onChoice('all', true);
            }
            setShown(true);
        }
        const reopen = () => { notice.current = false; setChip(false); setShown(true); };
        if (p.reopenEvent)
            window.addEventListener(p.reopenEvent, reopen);
        return () => { if (p.reopenEvent)
            window.removeEventListener(p.reopenEvent, reopen); };
        // the first look only: a later change of wording or region does not ask again
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const leave = () => { setShown(false); if (!notice.current)
        setChip(true); };
    useEffect(() => {
        if (!shown)
            return;
        const t = window.setTimeout(leave, cookieSeconds(notice.current ? 'notice' : 'ask', p.noticeSeconds) * 1000);
        const y0 = window.scrollY;
        const onScroll = () => { if (notice.current && Math.abs(window.scrollY - y0) > SCROLL_CLOSE_PX)
            leave(); };
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => { window.clearTimeout(t); window.removeEventListener('scroll', onScroll); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shown]);
    useEffect(() => { if (path !== first.current) {
        first.current = path;
        if (shown)
            leave();
    } }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
    if (hidden)
        return null;
    const choose = (c) => { notice.current = false; p.onChoice(c, false); setShown(false); setChip(false); };
    // in a notice region OK only closes the bar: consent was recorded when it showed
    const ok = () => { if (notice.current) {
        setShown(false);
    }
    else
        choose('all'); };
    if (chip && !shown)
        return _jsx("button", { type: "button", className: "ckbar-chip", "aria-label": "Cookie choices", onClick: () => { setChip(false); setShown(true); }, "data-testid": "cookie-chip", children: "Cookie choices" });
    if (!shown)
        return null;
    return (_jsxs("section", { className: "ckbar", role: "region", "aria-label": "Cookie notice", "data-testid": "cookie-bar", children: [_jsxs("p", { className: "ckbar__text", children: [p.text, " ", _jsx(Link, { href: p.privacyHref ?? '/privacy', prefetch: false, className: "ckbar__link", children: "Privacy" })] }), _jsxs("span", { className: "ckbar__btns", children: [_jsx("button", { type: "button", className: "ckbar__ok", onClick: ok, "data-testid": "cookie-ok", children: p.okLabel ?? 'OK' }), _jsx("button", { type: "button", className: "ckbar__quiet", onClick: () => choose('essential'), "data-testid": "cookie-essential", children: p.essentialLabel ?? 'Needed only' })] })] }));
}
