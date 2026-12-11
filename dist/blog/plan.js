import { findLinks } from "./lint.js";
/** A stable number from text, 0 to 99. */
export function bucket(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h % 100;
}
/** Links a post may carry: 30% of posts none, 30% one, 25% two, 15% three, never above the brand's cap. */
export function linkBudget(slugSeed, cfg) {
    const b = bucket(slugSeed);
    const n = b < 30 ? 0 : b < 60 ? 1 : b < 85 ? 2 : 3;
    return Math.min(n, cfg.maxLinks ?? 3, 4);
}
/** The businesses this topic may link to, at most the budget, the ones linked least so far first. */
export function planLinks(topic, cfg, published) {
    const budget = linkBudget(`${cfg.brandSlug}:${topic.id}`, cfg);
    if (budget === 0)
        return { budget, targets: [] };
    const count = {};
    for (const p of published)
        for (const l of findLinks(p.bodyMd, cfg))
            if (l.target)
                count[l.target] = (count[l.target] ?? 0) + 1;
    const relevant = cfg.targets.filter((t) => t.topics.some((x) => topic.tags.includes(x)));
    relevant.sort((a, b) => (count[a.key] ?? 0) - (count[b.key] ?? 0) || bucket(topic.id + a.key) - bucket(topic.id + b.key));
    return { budget: Math.min(budget, relevant.length), targets: relevant.slice(0, budget) };
}
