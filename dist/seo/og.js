var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
import { abs } from "./config.js";
// Share images (Open Graph, 1200x630). Two helpers:
//  - ogSvg(): a branded SVG for a page title, no dependencies, safe text. Good as a default/fallback and for tests.
//  - ogHandler(): a route handler for app/og/route.ts. The route passes `ImageResponse` from `next/og` (PNG, which social
//    networks need), so the bundler ships it; without it, or when it fails, the SVG answers. The title comes from the query
//    string and is length-capped. The kit imported next/og by itself at run time until 0.49.0: that import never resolved
//    in the built server, so every brand quietly served the SVG and shared links had no picture.
// Chat apps and X/LinkedIn do not render SVG: serve the PNG route from the page's og:image, keep the SVG as fallback.
export const OG_SIZE = { width: 1200, height: 630 };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Greedy word wrap into at most `lines` lines of `width` characters; the last line is cut with an ellipsis. */
export function wrapTitle(title, width = 26, lines = 3) {
    const out = [];
    let cur = '';
    for (const w of title.trim().split(/\s+/)) {
        if ((cur + ' ' + w).trim().length > width && cur) {
            out.push(cur);
            cur = w;
        }
        else
            cur = (cur + ' ' + w).trim();
    }
    if (cur)
        out.push(cur);
    if (out.length > lines) {
        const keep = out.slice(0, lines);
        keep[lines - 1] = keep[lines - 1].slice(0, Math.max(1, width - 1)).trimEnd() + '…';
        return keep;
    }
    return out;
}
export const DEFAULT_OG_STYLE = { background: '#111111', foreground: '#ffffff', accent: '#D0111B', font: 'Arial, Helvetica, sans-serif' };
export function ogSvg(o) {
    const s = { ...DEFAULT_OG_STYLE, ...o.style };
    const lines = wrapTitle(o.title.slice(0, 120));
    const { width: W, height: H } = OG_SIZE;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title)}">`
        + `<rect width="${W}" height="${H}" fill="${esc(s.background)}"/><rect x="72" y="72" width="96" height="8" fill="${esc(s.accent)}"/>`
        + (o.kicker ? `<text x="72" y="140" font-family="${esc(s.font)}" font-size="30" fill="${esc(s.accent)}" letter-spacing="2">${esc(o.kicker.toUpperCase().slice(0, 40))}</text>` : '')
        + lines.map((l, i) => `<text x="72" y="${240 + i * 90}" font-family="${esc(s.font)}" font-size="76" font-weight="700" fill="${esc(s.foreground)}">${esc(l)}</text>`).join('')
        + `<text x="72" y="${H - 72}" font-family="${esc(s.font)}" font-size="34" fill="${esc(s.foreground)}" opacity="0.8">${esc(o.brand)}</text></svg>`;
}
/** The URL of a page's share image route: /og?title=...&kicker=... (title capped, query encoded). */
export function ogUrl(c, o) {
    const q = new URLSearchParams({ title: o.title.slice(0, 120), ...(o.kicker ? { kicker: o.kicker.slice(0, 40) } : {}) });
    return abs(c, `${o.route ?? '/og'}?${q}`);
}
/** The logo file as a data address, or null when it cannot be read (the brand's name is drawn instead). */
export async function logoData(file) {
    try {
        // read at request time on the server; the bundler leaves the import alone, so a page that uses this module still builds
        const { readFile } = (await import(__rewriteRelativeImportExtension(/* webpackIgnore: true */ /* turbopackIgnore: true */ 'node:fs/promises')));
        const b = await readFile(`${process.cwd()}/public/${file}`);
        return `data:image/${file.endsWith('.svg') ? 'svg+xml' : 'png'};base64,${b.toString('base64')}`;
    }
    catch {
        return null;
    }
}
/** app/og/route.ts:  import { ImageResponse } from 'next/og';
 *  export const GET = ogHandler({ ImageResponse, brand: 'Zillions', logo: { file: 'logo.png', width: 300, height: 100 } }); */
export function ogHandler(o) {
    return async (req) => {
        const u = new URL(req.url);
        const title = (u.searchParams.get('title') ?? o.brand).slice(0, 120), kicker = u.searchParams.get('kicker')?.slice(0, 40) ?? undefined;
        const s = { ...DEFAULT_OG_STYLE, ...o.style };
        const cache = { 'cache-control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' };
        try {
            if (!o.ImageResponse)
                throw new Error('no ImageResponse');
            const logo = o.logo ? await logoData(o.logo.file) : null;
            const el = { type: 'div', props: { style: { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: s.background, color: s.foreground, fontFamily: 'sans-serif' }, children: [
                        { type: 'div', props: { style: { display: 'flex', flexDirection: 'column' }, children: [
                                    { type: 'div', props: { style: { width: 96, height: 8, background: s.accent, marginBottom: 32 } } },
                                    ...(kicker ? [{ type: 'div', props: { style: { fontSize: 30, color: s.accent, letterSpacing: 2, marginBottom: 24 }, children: kicker.toUpperCase() } }] : []),
                                    { type: 'div', props: { style: { fontSize: 76, fontWeight: 700, lineHeight: 1.15 }, children: title } }
                                ] } },
                        { type: 'div', props: { style: { display: 'flex', alignItems: 'center', fontSize: 34, gap: 20 }, children: [
                                    ...(logo ? [{ type: 'img', props: { src: logo, width: o.logo.width, height: o.logo.height } }] : []),
                                    ...(!logo || o.logo.name ? [{ type: 'div', props: { style: { opacity: 0.8 }, children: o.brand } }] : [])
                                ] } }
                    ] } };
            // drawn here, so a drawing error answers with the SVG and not a broken picture
            const png = await new o.ImageResponse(el, OG_SIZE).arrayBuffer();
            return new Response(png, { headers: { 'content-type': 'image/png', ...cache } });
        }
        catch {
            return new Response(ogSvg({ title, kicker, brand: o.brand, style: o.style }), { headers: { 'content-type': 'image/svg+xml; charset=utf-8', ...cache } });
        }
    };
}
