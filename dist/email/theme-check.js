// REQ-117, the email surface: a rendered email carries its own brand and no other (the owner's email branding rule).
// Each brand calls it over every template in its email preview test.
import { BRAND_NAMES } from '../../data/brand-names.mjs';
/** What is wrong with a rendered email, in plain words. Empty when it carries the brand. */
export function themeProblems(html, theme) {
    const out = [];
    const text = html.replace(/<[^>]*>/g, ' ');
    if (!text.includes(theme.name))
        out.push(`the name ${theme.name} is not in the email`);
    if (!html.toLowerCase().includes(theme.colour.toLowerCase()))
        out.push(`the brand colour ${theme.colour} is not used`);
    for (const [key, re] of Object.entries(BRAND_NAMES))
        if (key !== theme.brand && re.test(html))
            out.push(`another business is named: ${key}`);
    return out;
}
