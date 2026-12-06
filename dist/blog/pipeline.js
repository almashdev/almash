import { anchorUse, lintPost } from "./lint.js";
import { planLinks } from "./plan.js";
import { systemPrompt, userPrompt } from "./prompt.js";
export const slugOf = (title) => title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
/** The persona who has written the fewest posts (ties go to the order in the config). */
export function pickPersona(cfg, posts) {
    const n = (p) => posts.filter((x) => x.personaId === p.id).length;
    return [...cfg.personas].sort((a, b) => n(a) - n(b))[0];
}
export async function writeNextPost(d) {
    const { cfg, store, ask } = d;
    const now = d.now ?? new Date();
    const all = await store.list();
    const published = all.filter((p) => p.status === 'published');
    const lastAt = Math.max(0, ...published.map((p) => Date.parse(p.publishedAt ?? '') || 0));
    if (now.getTime() - lastAt < (cfg.cadenceDays ?? 3) * 86_400_000)
        return { done: 'waiting', reason: 'cadence' };
    const used = new Set(all.map((p) => p.topicId));
    const topic = cfg.topics.find((t) => !used.has(t.id));
    if (!topic)
        return { done: 'waiting', reason: 'no-topics' };
    const persona = pickPersona(cfg, all);
    const plan = planLinks(topic, cfg, published);
    let problems = [];
    let message;
    const tries = d.tries ?? 3;
    for (let i = 1; i <= tries; i++) {
        const r = await ask(systemPrompt(cfg, persona), userPrompt(cfg, topic, plan, problems));
        if (!r.ok) {
            message = r.message;
            break;
        }
        const j = (r.json ?? {});
        const text = { title: String(j.title ?? '').trim(), description: String(j.description ?? '').trim(), bodyMd: String(j.body_md ?? '').trim() };
        problems = lintPost(text, { cfg, topic, others: published.map((p) => ({ slug: p.slug, title: p.title, bodyMd: p.bodyMd })), anchorUse: anchorUse(published, cfg), linkBudget: plan.budget, allowedTargets: plan.targets.map((t) => t.key) });
        if (!problems.length) {
            const slug = slugOf(text.title);
            if (all.some((p) => p.slug === slug)) {
                problems = ['the title makes a web address another post already has: change the title'];
                continue;
            }
            const post = { slug, title: text.title, description: text.description, bodyMd: text.bodyMd, topicId: topic.id, personaId: persona.id, tags: topic.tags,
                status: 'published', links: plan.targets.map((t) => t.url).filter((u) => text.bodyMd.includes(u)), publishedAt: now.toISOString(), updatedAt: now.toISOString(), source: 'pipeline' };
            await store.save(post);
            return { done: 'published', post, attempts: i };
        }
    }
    return { done: 'failed', topicId: topic.id, problems, message };
}
