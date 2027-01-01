// The release check of kit learn (REQ-127, Node only): when a change alters what a screen shows, its guide, its What's new
// note and its release note (the investor deck reads those) change with it. Run by `almash-learn check`; README.md has the rules.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { uiLabels } from "./content.js";
const NOTES = 'src/features/whats-new/notes.ts';
const CODE = /\.(tsx?|jsx?|mjs)$/;
const TEST = /\.(test|spec)\./;
/** The labels of a file as a person reads them: they start with a capital letter. Class names, keys, import paths and
 *  CONSTANTS or ComponentNames are left out, so a change of style or wiring is not a change of a screen. */
export function screenLabels(source) {
    return uiLabels(source).filter((l) => /^~?[A-Z]/.test(l) && !/^[A-Z0-9_]+_[A-Z0-9_]*$/.test(l) && !/^[A-Z][a-z0-9]+[A-Z]\w*$/.test(l));
}
/** The address a page.tsx answers, or null for any other file: src/app/staff/(desk)/leads/page.tsx is /staff/leads. */
export function pageRoute(file) {
    const m = /(?:^|\/)app\/(?:(.*)\/)?page\.[jt]sx?$/.exec(file);
    return m ? `/${(m[1] ?? '').split('/').filter((p) => p && !/^\(.*\)$/.test(p)).join('/')}` : null;
}
/** releaseIgnore: "/blog" is a route and all under it ("/" is the home page only); "src/server" is a file or folder. */
export function isIgnored(file, ignore) {
    const route = pageRoute(file.replace(/(\/app\/(?:.*\/)?)[^/]+$/, '$1page.tsx'));
    return ignore.some((i) => { const at = i.startsWith('/') ? route : file; return at === i || !!at?.startsWith(`${i.replace(/\/$/, '')}/`) && i !== '/'; });
}
/** `Guide: none, <reason>` lines of commit messages and release notes. A line without a reason is reported and excuses nothing. */
export function optOuts(text) {
    const ok = new Set();
    const empty = [];
    for (const m of text.matchAll(/^[ \t]*(guide|what['\u2019]s new|deck|academy):[ \t]*none\b[ \t,.:;]*(.*)$/gim)) {
        const w = m[1].toLowerCase();
        const need = w === 'guide' ? 'Guide' : w === 'deck' ? 'Deck' : w === 'academy' ? 'Academy' : "What's new";
        if (/[a-z]{2}/i.test(m[2]))
            ok.add(need);
        else
            empty.push(need);
    }
    return { ok, empty };
}
const list = (a) => (a.length > 12 ? `${a.slice(0, 12).join(', ')} and ${a.length - 12} more` : a.join(', '));
const releaseIds = (src) => new Set([...src.matchAll(/\brelease:\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]));
export function releaseCheck(root, c, ci = !!process.env.CI) {
    const raw = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 29 });
    const git = (...a) => { try {
        return raw(...a).trim() || null;
    }
    catch {
        return null;
    } };
    // the base: where this branch left main; on main itself the last release tag, or the commit before
    let base = git('merge-base', 'origin/main', 'HEAD');
    if (base && base === git('rev-parse', 'HEAD')) {
        const tag = git('describe', '--tags', '--abbrev=0', '--match', 'r[0-9]*', '--match', 'release*', 'HEAD^');
        base = git('rev-parse', '--verify', `${tag ?? 'HEAD^'}^{commit}`);
    }
    const top = git('rev-parse', '--show-toplevel');
    if (!base || !top) {
        const m = 'release check: no commit to compare with (origin/main, a release tag or HEAD^ is not here)';
        return ci ? { problems: [`${m}: check out with fetch-depth: 0`], notices: [] } : { problems: [], notices: [`${m}, so it did not run`] };
    }
    const problems = [];
    const notices = [];
    const rel = (p) => relative(top, join(root, p));
    // paths in learn.config.json and in messages are relative to the business root, git's are to the repository
    const here = (p) => relative(root, join(top, p));
    const show = (p) => { try {
        return raw('show', `${base}:${p}`);
    }
    catch {
        return '';
    } };
    const now = (p) => (existsSync(join(top, p)) ? readFileSync(join(top, p), 'utf8') : '');
    const lines = (s) => s.split('\0').filter(Boolean);
    const under = (dirs) => dirs.map((d) => `:(top)${d}`);
    const changed = (dirs) => [...new Set([
            ...lines(raw('diff', '-z', '--name-only', '--no-renames', '--no-relative', base, '--', ...under(dirs))),
            ...lines(raw('ls-files', '-z', '--full-name', '--others', '--exclude-standard', '--', ...under(dirs)))
        ])];
    // a section that disappears takes every pass of it away: people would do it again
    const sections = rel(join(c.academy, 'sections'));
    const parse = (text) => { try {
        return JSON.parse(text);
    }
    catch {
        return null;
    } };
    const headFiles = lines(raw('ls-files', '-z', '--full-name', '--cached', '--others', '--exclude-standard', '--', ...under([sections]))).filter((f) => f.endsWith('.json'));
    const head = [...new Set(headFiles)].map((f) => parse(now(f))).filter((s) => s && !s.placeholder);
    const kept = new Set(head.map((s) => s.slug));
    for (const f of changed([sections]).filter((x) => x.endsWith('.json'))) {
        const was = parse(show(f));
        if (was && !was.placeholder && !kept.has(was.slug))
            problems.push(`academy/${was.slug}: the section is gone or has a new slug, so staff who passed it would do it again; keep the slug and change its content`);
    }
    // what the screens show, before and now: only changed files can add or remove a label
    const ui = c.ui.map(rel).filter((d) => !d.split('/').includes('node_modules'));
    const notesFile = rel(c.whatsNew ?? NOTES);
    const skip = new Set([notesFile, rel(c.deck)]);
    const isScreen = (f) => CODE.test(f) && !TEST.test(f) && !skip.has(f) && !isIgnored(here(f), c.releaseIgnore ?? []);
    const touched = ui.length ? changed(ui).filter(isScreen) : [];
    if (!touched.length)
        return { problems, notices };
    const isTouched = new Set(touched);
    const same = new Set();
    for (const f of lines(raw('ls-files', '-z', '--full-name', '--', ...under(ui))))
        if (isScreen(f) && !isTouched.has(f))
            for (const l of screenLabels(now(f)))
                same.add(l);
    const labels = (read) => new Set(touched.flatMap((f) => screenLabels(read(f))));
    const before = labels(show), after = labels(now);
    const added = [...after].filter((l) => !before.has(l) && !same.has(l));
    const removed = [...before].filter((l) => !after.has(l) && !same.has(l));
    const routes = (read) => new Set(touched.filter((f) => pageRoute(f) && read(f)).map((f) => pageRoute(f)));
    const wasRoutes = routes(show), isRoutes = routes(now);
    const newRoutes = [...isRoutes].filter((r) => !wasRoutes.has(r)), goneRoutes = [...wasRoutes].filter((r) => !isRoutes.has(r));
    if (!added.length && !removed.length && !newRoutes.length && !goneRoutes.length)
        return { problems, notices };
    const notes = changed([rel(c.releases)]).filter((f) => f.endsWith('.md') && now(f));
    const out = optOuts([git('log', '--format=%B', `${base}..HEAD`) ?? '', ...notes.map(now)].join('\n'));
    const missing = [];
    const need = (n, met, what) => { if (!met && !out.ok.has(n))
        missing.push(`  ${n}: ${what}${out.empty.includes(n) ? ` ("${n}: none" needs a reason after it)` : ''}`); };
    need('Guide', changed([rel(c.guides.src)]).length > 0, `change the chapter in ${c.guides.src}`);
    if (now(notesFile)) {
        const was = releaseIds(show(notesFile));
        need("What's new", [...releaseIds(now(notesFile))].some((r) => !was.has(r)), `add a release to ${here(notesFile)}`);
    }
    else
        notices.push(`release check: no What's new notes at ${here(notesFile)} (whatsNew in learn.config.json), so none was asked for`);
    need('Deck', notes.length > 0, `add or change a release note in ${c.releases} (the investor updates come from it)`);
    // the academy only when a section still names something a screen no longer shows (words under 4 letters are everywhere)
    const stale = head.flatMap((s) => {
        const text = JSON.stringify([s.title, s.blurb, s.lessons, s.questions]);
        const hit = removed.filter((l) => l.length > 3 && !l.startsWith('~') && new RegExp(`(?<![\\w])${JSON.stringify(l).slice(1, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`).test(text));
        return hit.length ? [`${s.slug} (${list(hit)})`] : [];
    });
    need('Academy', !stale.length, `these sections name labels no screen shows now: ${stale.join('; ')}`);
    if (missing.length) {
        const what = [['new routes', newRoutes], ['removed routes', goneRoutes], ['new labels', added], ['removed labels', removed]];
        problems.push([
            `release check: the screens changed since ${base.slice(0, 7)}, and this is missing:`, ...missing,
            ...what.filter(([, v]) => v.length).map(([k, v]) => `  ${k}: ${list(v)}`),
            '  Nothing to write? Put a line such as "Guide: none, <reason>" in a commit message or the release note.'
        ].join('\n'));
    }
    return { problems, notices };
}
