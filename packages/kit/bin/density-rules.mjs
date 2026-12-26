#!/usr/bin/env node
// Calm work pages (Almash REQ-112; reference platform REQ-1036, REQ-1297): a portal page shows the key status and the next action. Help
// text lives in the guides, details behind a tap. Run from the app's root, part of `npm run lint`:
//
//   almash-density-rules            fails on any breach that is not in scripts/density-rules.baseline.json
//   almash-density-rules --update   shrinks the baseline (removes fixed entries); --update --init writes the first one
//   almash-density-rules --list     prints every breach
//   --roots src/app/shop,src/features/shop   more folders of work pages, beside the usual ones below
//
//   purpose  a page head's line (purpose, lead, sub) over 90 characters: one short line, or none
//   para     a paragraph (<p>) of fixed text over 200 characters: an explanation on a work page
//   empty    the words of an empty list over 80 characters: one short sentence
//   tiles    more than 4 stat tiles in one Tiles row
//   long     a page file that stacks more than 8 cards or sections: use tabs, or a page for each job
// A line (or the line above it) with "density-allow" and a reason is let through: legal words a person must read, a signing page's terms.
import ts from 'typescript';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const WEB = process.cwd();
const BASELINE = join(WEB, 'scripts/density-rules.baseline.json');
export const LIMITS = { purpose: 90, para: 200, empty: 80, tiles: 4, long: 8 };

// the portals (work pages): every role's pages, and the components they draw. A folder a business does not have is passed over.
const extra = process.argv.indexOf('--roots');
const ROOTS = [...new Set(['staff', 'admin', 'account', 'owner', 'investor', 'crew', 'supplier', 'partner', 'shop', 'seller', 'client'].flatMap((r) => [`src/app/${r}`, `src/features/${r}`])
  .concat(['src/app/(portal)', 'src/features/portal', 'src/features/staff-ops', 'src/features/money'], extra > 0 ? (process.argv[extra + 1] ?? '').split(',').filter(Boolean) : []))];

function* tsxFiles(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) yield* tsxFiles(p);
    else if (f.endsWith('.tsx') && !f.endsWith('.test.tsx')) yield p;
  }
}
/** The fixed text a JSX node holds (its text and string literals; expressions count as nothing). */
function textOf(n) {
  if (ts.isJsxText(n)) return n.text.replace(/\s+/g, ' ');
  if (ts.isJsxExpression(n)) return n.expression && (ts.isStringLiteral(n.expression) || ts.isNoSubstitutionTemplateLiteral(n.expression)) ? n.expression.text : '';
  if (ts.isJsxElement(n)) return n.children.map(textOf).join('');
  return '';
}
const strOf = (init) => {
  if (!init) return null;
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression) {
    const e = init.expression;
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
    if (ts.isTemplateExpression(e)) return e.head.text + e.templateSpans.map((s) => s.literal.text).join('');
    if (ts.isJsxElement(e) || ts.isJsxFragment(e)) return textOf(e);
  }
  return null;
};

/** The breaches of one file: [{ rule, line, text }]. Exported for the unit test. */
export function breaches(src, name = 'x.tsx') {
  const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = src.split('\n');
  const out = [];
  const add = (rule, node, text) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
    if (/density-allow/.test(lines[line] ?? '') || /density-allow/.test(lines[line - 1] ?? '')) return;
    out.push({ rule, line: line + 1, text: text.trim().slice(0, 160) });
  };
  const visit = (n) => {
    if (ts.isJsxAttribute(n)) {
      const k = n.name.getText(sf), v = strOf(n.initializer);
      if (v != null && (k === 'purpose' || k === 'lead' || k === 'sub') && v.length > LIMITS.purpose) add('purpose', n, v);
      if (v != null && k === 'empty' && v.length > LIMITS.empty) add('empty', n, v);
      if (k === 'items' && n.parent?.parent && ts.isJsxOpeningLikeElement(n.parent.parent) && n.parent.parent.tagName.getText(sf) === 'Tiles'
        && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression && ts.isArrayLiteralExpression(n.initializer.expression)
        && n.initializer.expression.elements.length > LIMITS.tiles) add('tiles', n, `${n.initializer.expression.elements.length} tiles`);
    }
    if (ts.isJsxElement(n) && n.openingElement.tagName.getText(sf) === 'p') {
      const t = textOf(n).replace(/\s+/g, ' ').trim();
      if (t.length > LIMITS.para) add('para', n, t);
    }
    if (ts.isJsxElement(n) && n.openingElement.tagName.getText(sf) === 'Empty') {
      const t = textOf(n).replace(/\s+/g, ' ').trim();
      if (t.length > LIMITS.empty) add('empty', n, t);
    }
    if (ts.isJsxElement(n) && /^(Card|Section|section)$/.test(n.openingElement.tagName.getText(sf))) { first ??= n; stacked++; }
    ts.forEachChild(n, visit);
  };
  let stacked = 0, first = null;
  visit(sf);
  if (/(^|\/)page\.tsx$/.test(name) && stacked > LIMITS.long) add('long', first, `more than ${LIMITS.long} cards or sections in one page file`);
  return out;
}

const key = (file, b) => `${file}|${b.rule}|${createHash('sha1').update(b.text).digest('hex').slice(0, 12)}`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const found = new Map();
  for (const root of ROOTS) for (const f of tsxFiles(join(WEB, root))) {
    const rel = relative(WEB, f);
    for (const b of breaches(readFileSync(f, 'utf8'), rel)) {
      const k = key(rel, b);
      found.set(k, [...(found.get(k) ?? []), { ...b, file: rel }]);
    }
  }
  const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
  if (process.argv.includes('--update')) {
    // only ever shrinks: an entry not in the old baseline is not added (pass --init to write the first one)
    const keep = [...found.entries()].filter(([k]) => process.argv.includes('--init') || k in base);
    writeFileSync(BASELINE, JSON.stringify(Object.fromEntries(keep.sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.length])), null, 1) + '\n');
    console.log(`density-rules: baseline written, ${keep.length} entries`);
    process.exit(0);
  }
  const fresh = [];
  for (const [k, v] of found) if (v.length > (base[k] ?? 0)) fresh.push(...v.slice(base[k] ?? 0));
  if (process.argv.includes('--list')) for (const [, v] of found) for (const b of v) console.log(`${b.file}:${b.line}  ${b.rule}  ${b.text}`);
  if (fresh.length) {
    for (const b of fresh) console.error(`${b.file}:${b.line}  ${b.rule}  ${b.text}`);
    console.error(`\ndensity-rules: ${fresh.length} new breach(es). A work page shows the status and the next action; move explanations to the guides,`
      + ` details behind a tab, or write density-allow with a reason. Limits: ${JSON.stringify(LIMITS)}.`);
    process.exit(1);
  }
  const stale = Object.keys(base).filter((k) => !found.has(k)).length;
  console.log(`density-rules: ok (${found.size} known breaches in the baseline${stale ? `, ${stale} fixed: run with --update to shrink it` : ''})`);
}
