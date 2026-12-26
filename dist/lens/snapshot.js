// Lens: a masked copy of the page the visitor has open, as one string. The copy is taken from the live page, never sent as
// it is. Inputs, text areas and menus are emptied (nothing a person typed or picked leaves the browser), scripts and frames
// are removed, emails and phone numbers in the text become dots, and anything marked data-lens-mask, the chat window or a
// card field is blanked. Links lose their address; data-*, title, alt and placeholder attributes are dropped. Client only.
import { maskText } from "./model.js";
const DROP = 'script,noscript,iframe,object,embed,template,meta,base,link[rel=preload],link[rel=modulepreload],link[rel=prefetch],link[rel=dns-prefetch],link[rel=preconnect]';
const BLANK = '[data-lens-mask],[data-chat],[data-ak-chat],[aria-label="Chat"],[autocomplete*="cc-"]';
const MAX_NODES = 12_000;
const dots = (s) => s.replace(/[^\s]/g, '•');
/** The page as masked HTML, or null when it is too large to be worth sending. */
export function snapshotHtml(doc = document) {
    const root = doc.documentElement;
    if (root.getElementsByTagName('*').length > MAX_NODES)
        return null;
    const copy = root.cloneNode(true);
    for (const el of Array.from(copy.querySelectorAll(DROP)))
        el.remove();
    // canvases and videos stay as empty boxes of the same size, so the layout holds
    const liveBoxes = Array.from(doc.querySelectorAll('canvas,video'));
    Array.from(copy.querySelectorAll('canvas,video')).forEach((el, i) => {
        const r = liveBoxes[i]?.getBoundingClientRect();
        const box = doc.createElement('div');
        box.setAttribute('style', `width:${Math.round(r?.width ?? 0)}px;height:${Math.round(r?.height ?? 0)}px;background:#e5e5e5`);
        el.replaceWith(box);
    });
    for (const el of Array.from(copy.querySelectorAll('*'))) {
        for (const a of Array.from(el.attributes)) {
            const n = a.name.toLowerCase();
            if (n.startsWith('on') || n === 'nonce' || n === 'srcdoc' || n === 'integrity')
                el.removeAttribute(a.name);
            else if ((n === 'href' || n === 'src' || n === 'action') && /^\s*(javascript|data:text\/html)/i.test(a.value))
                el.setAttribute(a.name, '#');
        }
        const tag = el.tagName;
        if (tag === 'INPUT') {
            const t = (el.getAttribute('type') ?? 'text').toLowerCase();
            if (!['submit', 'button', 'reset', 'image'].includes(t)) {
                el.removeAttribute('value');
                el.removeAttribute('checked');
            }
            else if (t === 'image')
                el.removeAttribute('value');
        }
        else if (tag === 'TEXTAREA')
            el.textContent = '';
        else if (tag === 'OPTION')
            el.removeAttribute('selected');
        else if (tag === 'FORM') {
            el.removeAttribute('action');
            el.removeAttribute('method');
        }
        if (el.hasAttribute('contenteditable'))
            el.textContent = '';
        // a picture of the page needs no link addresses: one can hold a private key (a pay or signing link), a phone or an email
        if (/^(a|area)$/i.test(tag)) {
            for (const n of ['href', 'xlink:href'])
                if (el.hasAttribute(n))
                    el.setAttribute(n, '#');
            el.removeAttribute('ping');
        }
        const href = el.getAttribute('href');
        if (href && /[?#]/.test(href))
            el.setAttribute('href', href.replace(/[?#].*$/s, '') || '#');
    }
    for (const el of Array.from(copy.querySelectorAll(BLANK))) {
        for (const x of [el, ...Array.from(el.querySelectorAll('*'))])
            for (const a of ['src', 'srcset', 'poster', 'aria-label', 'value'])
                x.removeAttribute(a);
        const w = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode())
            n.nodeValue = dots(n.nodeValue ?? '');
    }
    // data-* attributes, titles, alt and placeholder text can carry a name or a record: none of it leaves the browser
    for (const el of Array.from(copy.querySelectorAll('*'))) {
        for (const a of Array.from(el.attributes)) {
            const n = a.name.toLowerCase();
            if (n.startsWith('data-') || n === 'title' || n === 'alt' || n === 'placeholder')
                el.removeAttribute(a.name);
        }
    }
    const w = doc.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    // not the site's own stylesheet: it holds no visitor text, masking it broke long numbers in it and held a slow phone for 100 ms
    for (let n = w.nextNode(); n; n = w.nextNode())
        if (n.nodeValue && n.nodeValue.length > 5 && n.parentNode?.nodeName.toUpperCase() !== 'STYLE')
            n.nodeValue = maskText(n.nodeValue);
    // everything resolves against the site
    const head = copy.querySelector('head');
    if (head) {
        const base = doc.createElement('base');
        base.setAttribute('href', location.origin + '/');
        head.prepend(base);
    }
    return '<!doctype html>' + copy.outerHTML;
}
/** gzip then base64, in the browser; null when the browser cannot compress or the result is too large to send. */
export async function packHtml(html, maxChars) {
    if (typeof CompressionStream === 'undefined')
        return null;
    const buf = await new Response(new Blob([html]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const bytes = new Uint8Array(buf);
    if ((bytes.length * 4) / 3 > maxChars)
        return null;
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
}
