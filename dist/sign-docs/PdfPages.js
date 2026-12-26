'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { drawPage, openPdf, pageShapes } from "./pdf-view.js";
export const boxAt = (f) => ({ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` });
/** The words in a place, sized as the PDF prints them. */
export const PlaceText = ({ kind, h, children }) => {
    const hand = kind === 'signature' || kind === 'initials';
    return _jsx("span", { className: "sd-words", "data-hand": hand || undefined, style: { fontSize: `min(${(h * 72).toFixed(2)}cqh, ${kind === 'signature' ? 3 : hand ? 1.9 : 1.35}cqh)` }, children: children });
};
/** The pages of a PDF, one under the other, each drawn when it comes near the screen. `over` puts boxes on a page: its box has
 *  the size of the page, so a place in parts of the page is a plain percentage. */
export function PdfPages({ url, over, onReady, vendor }) {
    const [doc, setDoc] = useState(null);
    const [failed, setFailed] = useState(false);
    const ready = useRef(onReady);
    useEffect(() => { ready.current = onReady; });
    useEffect(() => {
        let off = false;
        openPdf(url, vendor).then(async (pdf) => { const shapes = await pageShapes(pdf); if (!off) {
            setDoc({ pdf, shapes });
            ready.current?.(pdf);
        } }).catch((e) => { console.error(`sign-docs: the PDF was not shown: ${e.message}`); if (!off)
            setFailed(true); });
        return () => { off = true; };
    }, [url, vendor]);
    if (failed)
        return _jsx("p", { role: "alert", className: "sd-card sd-bad", children: _jsxs("span", { children: ["The PDF could not be shown. Reload the page, or ", _jsx("a", { href: url, children: "download the PDF" }), "."] }) });
    if (!doc)
        return _jsx("p", { role: "status", className: "sd-card sd-note", children: "Opening the PDF" });
    return (_jsx("ol", { className: "sd-pages", "data-testid": "pdf-pages", children: doc.shapes.map((shape, i) => (_jsxs("li", { children: [_jsxs("p", { className: "sd-small", children: ["Page ", i + 1, " of ", doc.shapes.length] }), _jsxs("div", { "data-page": i + 1, className: "sd-page", style: { aspectRatio: `1 / ${shape}` }, children: [_jsx(PageCanvas, { pdf: doc.pdf, n: i + 1 }), over(i + 1)] })] }, i))) }));
}
function PageCanvas({ pdf, n }) {
    const ref = useRef(null);
    const [bad, setBad] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        const see = new IntersectionObserver((list) => {
            if (!list.some((e) => e.isIntersecting))
                return;
            see.disconnect();
            void drawPage(pdf, n, el, Math.min(1800, Math.max(900, el.clientWidth * (window.devicePixelRatio || 1)))).catch(() => setBad(true));
        }, { rootMargin: '600px' });
        see.observe(el);
        return () => see.disconnect();
    }, [pdf, n]);
    return _jsxs(_Fragment, { children: [_jsx("canvas", { ref: ref, role: "img", "aria-label": `Page ${n} of the document`, className: "sd-canvas" }), bad && _jsxs("p", { role: "alert", className: "sd-card sd-bad sd-over", children: ["Page ", n, " could not be shown. Download the PDF and read it there before you sign."] })] });
}
