export function createLearn(rpc) {
    const call = async (fn, args) => (await rpc(fn, args));
    return {
        guides: (staff) => call('learn_guides', { p_staff: staff }),
        publicGuide: (portal) => call('learn_guide_public', { p_portal: portal }),
        home: (staff) => call('learn_home', { p_staff: staff }),
        section: (staff, slug) => call('learn_section', { p_staff: staff, p_slug: slug }),
        attempt: (staff, slug, answers) => call('learn_attempt', { p_staff: staff, p_slug: slug, p_answers: { answers } }),
        seen: (staff, lesson) => call('learn_lesson_seen', { p_staff: staff, p_lesson: lesson }),
        gate: (staff) => call('learn_gate', { p_staff: staff }),
        /** Whether the person is an administrator here (for a page guard; every learn function checks it again). */
        isAdmin: async (staff) => (await call('learn_is_admin', { p_staff: staff })) === true,
        admin: (staff) => call('learn_admin', { p_staff: staff }),
        save: (staff, change) => call('learn_admin_save', { p_staff: staff, p: change })
    };
}
/** Pages a gated staff member may still open: the academy, the guide and signing out. */
export function gateAllows(path, base) {
    const p = path.split(/[?#]/)[0];
    return [base.academy, base.guide].some((b) => p === b || p.startsWith(`${b}/`));
}
const str = (f, k) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The quiz form: one radio group per question, named q0, q1, ... in the quiz's order. Null when a question is unanswered. */
export function parseQuiz(f) {
    const slug = str(f, 'slug');
    const total = Number(str(f, 'total'));
    if (!SLUG.test(slug) || !Number.isInteger(total) || total < 1 || total > 200)
        return null;
    const answers = [];
    for (let i = 0; i < total; i++) {
        const v = str(f, `q${i}`);
        if (!/^\d{1,2}$/.test(v))
            return null;
        answers.push(Number(v));
    }
    return { slug, answers };
}
/** Scenes as an Admin types them: one scene per block, blocks apart by a blank line; the first line is the caption,
 *  lines starting with "- " are points, a line starting with "Say:" is what is read aloud. */
export function parseScenes(text) {
    return text.replace(/\r/g, '').split(/\n\s*\n/).map((block) => block.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length > 0).map((lines) => {
        const scene = { caption: lines[0].slice(0, 300) };
        const points = lines.slice(1).filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim()).filter(Boolean);
        const say = lines.slice(1).find((l) => /^say:/i.test(l));
        if (points.length)
            scene.points = points;
        if (say)
            scene.say = say.replace(/^say:\s*/i, '');
        return scene;
    });
}
/** The text form of scenes, for the editor (parseScenes reads it back). */
export function scenesText(scenes) {
    return scenes.map((s) => [s.caption, ...(s.points ?? []).map((p) => `- ${p}`), ...(s.say ? [`Say: ${s.say}`] : [])].join('\n')).join('\n\n');
}
/** An Admin's edit from the academy setup forms (field op picks the change). Null when the form is not one of them. */
export function parseAdminChange(f) {
    const op = str(f, 'op');
    const options = () => str(f, 'options').split('\n').map((s) => s.trim()).filter(Boolean);
    const answer = () => Number(str(f, 'answer')) - 1;
    switch (op) {
        case 'settings': {
            const p = Number(str(f, 'pass_pct'));
            return Number.isFinite(p) ? { op, pass_bps: Math.round(p * 100), gate: str(f, 'gate') === 'on' } : null;
        }
        case 'section': return SLUG.test(str(f, 'slug')) ? { op, slug: str(f, 'slug'), title: str(f, 'title'), blurb: str(f, 'blurb') } : null;
        case 'lesson': return UUID.test(str(f, 'id')) ? { op, id: str(f, 'id'), title: str(f, 'title'), scenes: parseScenes(str(f, 'scenes')) } : null;
        case 'question': return UUID.test(str(f, 'id')) ? { op, id: str(f, 'id'), prompt: str(f, 'prompt'), options: options(), answer: answer(), explain: str(f, 'explain') } : null;
        case 'question_add': return SLUG.test(str(f, 'slug')) ? { op, slug: str(f, 'slug'), prompt: str(f, 'prompt'), options: options(), answer: answer(), explain: str(f, 'explain') } : null;
        case 'question_delete': return UUID.test(str(f, 'id')) ? { op, id: str(f, 'id') } : null;
        default: return null;
    }
}
/** The message of a refusal the database wrote for people, or a plain fallback. */
export function learnError(e) {
    const m = e instanceof Error ? e.message : '';
    return m && m.length < 200 && !/relation|column|function|syntax|violates/i.test(m) ? m : 'Something went wrong and nothing was saved. Try again.';
}
