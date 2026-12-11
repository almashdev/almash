import { PRIVATE_PATHS } from "./crawlers.js";
export function robotsTxt(o) {
    const origin = o.origin.replace(/\/$/, '');
    if (o.closed)
        return 'User-agent: *\nDisallow: /\n';
    const priv = [...new Set([...PRIVATE_PATHS, ...(o.privatePaths ?? [])])];
    const rules = [...(o.allow ?? []).map((p) => `Allow: ${p}`), ...priv.map((p) => `Disallow: ${p}`)];
    const lines = ['User-agent: *', ...rules, ''];
    const maps = (o.sitemaps?.length ? o.sitemaps : ['/sitemap.xml']).map((s) => (/^https?:/.test(s) ? s : origin + s));
    lines.push(...maps.map((m) => `Sitemap: ${m}`), '');
    return lines.join('\n');
}
