// REQ-067: builds what the Almash role agents learn, on the office PC, from the brand repos cloned next to this one.
// Nothing built here is committed (agents/knowledge/ is ignored): the brand docs hold plans and figures.
//   per business: the lessons and quiz questions of the academy paths of the role (docs/academy), plus the master spec
//   and owner docs (docs/owner), written to knowledge/<slug>/ for the agent to read, and a compact handbook text.
// A business with no academy is "handbook only": its docs are loaded, there is no quiz, and the hub says so.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 32);
const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const readText = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');

/** A lesson's scenes as plain text: each caption, then its points. */
export function lessonText(l) {
  return (l.scenes ?? []).map((s) => [s.caption, ...(s.points ?? []).map((p) => `- ${p}`)].filter(Boolean).join('\n')).join('\n');
}

/** The first folder of `dirs` that exists under `root`. */
export function brandDir(root, b) {
  return b.dirs.map((d) => join(root, d)).find((d) => existsSync(d)) ?? null;
}

/** Sections of the academy paths of this role in one brand repo: [{slug, title, lessons[], questions[]}] (a section once, in path order). */
export function academySections(dir, paths) {
  const p = readJson(join(dir, 'docs/academy/paths.json'));
  if (!p) return [];
  const seen = new Set(), out = [];
  for (const path of (p.paths ?? []).filter((x) => paths.includes(x.code))) {
    for (const slug of path.sections ?? []) {
      if (seen.has(slug)) continue;
      const s = readJson(join(dir, 'docs/academy/sections', `${slug}.json`));
      if (!s) continue;
      seen.add(slug);
      out.push({ slug, title: s.title ?? slug, lessons: (s.lessons ?? []).map((l) => ({ title: l.title, text: lessonText(l) })), questions: s.questions ?? [] });
    }
  }
  return out;
}

/** Owner docs to hand to the agent: master spec, then requirements as headings and their Rule lines. Capped. */
export function ownerDocs(dir) {
  const spec = readText(join(dir, 'docs/owner/master-spec.md'));
  const req = readText(join(dir, 'docs/owner/requirements.md'));
  const rules = req.split('\n').filter((l) => /^(###? |- Rule:|- Done when:)/.test(l)).join('\n');
  return { spec: spec.slice(0, 60_000), rules: rules.slice(0, 40_000) };
}

/**
 * Builds the knowledge for one role. Returns {sections, handbook, written}:
 *   sections: what to register with the hub [{business, section, hash, quiz, title}] and the quizzes to take (data)
 *   handbook: the lessons of every business as one text (the academy quizzes are taken from it)
 * and writes knowledge/<slug>/{lessons.md,master-spec.md,owner-rules.md} for the agent to read on demand.
 */
export function buildKnowledge({ root, brands, role, rolePaths, outDir }) {
  const sections = [], handbook = [], missing = [];
  rmSync(outDir, { recursive: true, force: true });
  for (const b of brands) {
    const dir = brandDir(root, b);
    if (!dir) { missing.push(b.slug); continue; }
    const acad = academySections(dir, rolePaths);
    const docs = ownerDocs(dir);
    const bdir = join(outDir, b.slug);
    mkdirSync(bdir, { recursive: true });
    if (docs.spec) writeFileSync(join(bdir, 'master-spec.md'), docs.spec);
    if (docs.rules) writeFileSync(join(bdir, 'owner-rules.md'), docs.rules);
    const parts = [`## ${b.name} (${b.slug})`];
    for (const s of acad) {
      const body = s.lessons.map((l) => `### ${l.title}\n${l.text}`).join('\n');
      parts.push(`#### Section: ${s.title}\n${body}`);
      sections.push({ business: b.slug, section: s.slug, hash: sha(JSON.stringify([s.lessons, s.questions])), quiz: s.questions.length > 0, title: s.title, questions: s.questions });
    }
    if (!acad.length && (docs.spec || docs.rules)) {
      parts.push(`(No academy for this business. Read knowledge/${b.slug}/ before you answer.)\n${docs.spec.slice(0, 8000)}`);
      sections.push({ business: b.slug, section: 'handbook', hash: sha(docs.spec + docs.rules), quiz: false, title: 'Master spec and owner docs (no quiz)', questions: [] });
    }
    if (!acad.length && !docs.spec && !docs.rules) { missing.push(b.slug); continue; }
    writeFileSync(join(bdir, 'lessons.md'), parts.join('\n'));
    handbook.push(parts.join('\n'));
  }
  return { sections, handbook: handbook.join('\n\n').slice(0, 180_000), missing };
}

export const listKnowledge = (outDir) => (existsSync(outDir) ? readdirSync(outDir) : []);
