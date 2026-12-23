#!/usr/bin/env node
// One owner per UI component and layouts that adapt from 320px (Almash REQ-112). Run from the app's root, part of `npm run lint`:
//
//   almash-component-rules            fails on any breach that is not in scripts/component-rules.baseline.json
//   almash-component-rules --update   shrinks the baseline (removes fixed entries); --update --init writes the first one
//   almash-component-rules --list     prints every breach
//
//   owner        a component name defined at the top level of two or more files under src. Import the shared one (@almash/kit first),
//                or give a part that is really different its own name. Next route files and tests are not counted.
//   fixed-width  a width or min-width of 320px or more, in CSS (a rule without a max-width) or an inline style, that breaks a
//                320px phone. Use max-width, min(), clamp(), % or a grid.
//   placeholder-icon  the site builder's own logo left in public/ or src/app as the tab, phone or share icon (Almash REQ-090).
//                Put the brand's real logo there. It has no baseline: it always fails.
// A line (or the line above it) with "adaptive-allow" and a reason is let through: a table that scrolls in its own box, a drawing.
import ts from 'typescript';
import { readFileSync, realpathSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const WEB = process.cwd();
const BASELINE = join(WEB, 'scripts/component-rules.baseline.json');
export const MIN_FIXED_PX = 320;
const ROUTE = /^(page|layout|loading|error|global-error|not-found|template|default|route|opengraph-image|twitter-image|icon|apple-icon)\.tsx?$/;
// a game's art is drawn at its own size
const WIDTH_EXEMPT = /^src\/features\/games\//;

// the site builder's starter icons (sha256): apple-icon, icon-dark-32x32, icon-light-32x32, icon-192, icon-512, icon.svg
const PLACEHOLDER = new Set(['da678942d4656a903f61000551cc51c09464d7a223faaae304e8210e1ca19257', '8a1570b2955c3748b6844356a7487d88c60f9f1e699e870a3452a3decd1ba03c',
  '83145e5bb033ace23cd8e7fbb63e7c39733aaf58f8a7280d7800995cced6f7c2', 'e9cf03e22577598197813a9f1122cc0a1f13304ac0fdcdaa7f1538e01a4df20a',
  'd0e73a69d706c10300a75c5f1bfdceaa897f8eb7a05a4dc4d8925050fc22bd7e', '263f117c0c69a44d3206a5702105c178ebaa164bca325f3c3973a13bd948f1bf']);

/** Is this file one of the site builder's starter icons? Exported for the unit test. */
export const isPlaceholderIcon = (bytes, known = PLACEHOLDER) => known.has(createHash('sha256').update(bytes).digest('hex'));

function* walk(dir, ext) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'node_modules' && f !== 'generated') yield* walk(p, ext); }
    else if (f.endsWith(ext) && !f.endsWith(`.test${ext}`)) yield p;
  }
}

/** The names of the components defined at the top level of a file (exported or not). Exported for the unit test. */
export function componentNames(src, name = 'x.tsx') {
  const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name && /^[A-Z]/.test(st.name.text)) out.push(st.name.text);
    else if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) {
      const i = d.initializer;
      if (ts.isIdentifier(d.name) && /^[A-Z][a-z]/.test(d.name.text) && i && (ts.isArrowFunction(i) || ts.isFunctionExpression(i)
        || (ts.isCallExpression(i) && /^(memo|forwardRef|React\.memo|React\.forwardRef)$/.test(i.expression.getText(sf))))) out.push(d.name.text);
    }
  }
  return out;
}

/** Fixed widths in an inline style (tsx) or a stylesheet (css): [{ line, text }]. Exported for the unit test. */
export function fixedWidths(src, kind) {
  const lines = src.split('\n');
  const out = [];
  const allowed = (n) => /adaptive-allow/.test(lines[n] ?? '') || /adaptive-allow/.test(lines[n - 1] ?? '');
  if (kind === 'css') {
    const plain = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
    for (const m of plain.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (/max-width\s*:/.test(m[2])) continue;
      for (const w of m[2].matchAll(/(?:^|[;\s])(?:min-)?width\s*:\s*(\d+(?:\.\d+)?)px/g)) {
        if (parseFloat(w[1]) < MIN_FIXED_PX) continue;
        const at = m.index + m[0].indexOf(w[0]);
        const n = plain.slice(0, at).split('\n').length - 1;
        if (!allowed(n)) out.push({ line: n + 1, text: `${m[1].trim().slice(0, 60)} { ${w[0].replace(/^[;\s]+/, '')} }` });
      }
    }
    return out;
  }
  const sf = ts.createSourceFile('x.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visit = (n) => {
    if (ts.isJsxAttribute(n) && n.name.getText(sf) === 'style' && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression && ts.isObjectLiteralExpression(n.initializer.expression)) {
      const props = n.initializer.expression.properties;
      if (!props.some((p) => ts.isPropertyAssignment(p) && p.name.getText(sf) === 'maxWidth')) for (const p of props) {
        if (!ts.isPropertyAssignment(p) || !/^(width|minWidth)$/.test(p.name.getText(sf))) continue;
        const v = p.initializer;
        const px = ts.isNumericLiteral(v) ? parseFloat(v.text) : ts.isStringLiteral(v) && /^\d+(\.\d+)?(px)?$/.test(v.text) ? parseFloat(v.text) : 0;
        const line = sf.getLineAndCharacterOfPosition(p.getStart(sf)).line;
        if (px >= MIN_FIXED_PX && !allowed(line)) out.push({ line: line + 1, text: p.getText(sf) });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const icons = ['public', 'src/app'].flatMap((d) => (existsSync(join(WEB, d)) ? readdirSync(join(WEB, d)).map((f) => join(d, f)) : []))
    .filter((f) => /\.(png|svg|ico)$/.test(f) && isPlaceholderIcon(readFileSync(join(WEB, f))));
  if (icons.length) {
    console.error(`component-rules: placeholder-icon  ${icons.join(', ')}  the site builder's logo, not the brand's. Put the brand's real logo there.`);
    process.exit(1);
  }
  const byName = new Map(); // component name -> files
  const found = new Map(); // key -> [{ where, text }]
  const add = (k, w) => found.set(k, [...(found.get(k) ?? []), w]);
  for (const f of walk(join(WEB, 'src'), '.tsx')) {
    const rel = relative(WEB, f);
    const src = readFileSync(f, 'utf8');
    if (!ROUTE.test(basename(f))) for (const n of new Set(componentNames(src, rel))) byName.set(n, [...(byName.get(n) ?? []), rel]);
    if (!WIDTH_EXEMPT.test(rel)) for (const b of fixedWidths(src, 'tsx')) add(`${rel}|fixed-width|${createHash('sha1').update(b.text).digest('hex').slice(0, 12)}`, { where: `${rel}:${b.line}`, text: b.text });
  }
  for (const f of walk(join(WEB, 'src'), '.css')) {
    const rel = relative(WEB, f);
    if (WIDTH_EXEMPT.test(rel)) continue;
    for (const b of fixedWidths(readFileSync(f, 'utf8'), 'css')) add(`${rel}|fixed-width|${createHash('sha1').update(b.text).digest('hex').slice(0, 12)}`, { where: `${rel}:${b.line}`, text: b.text });
  }
  for (const [n, files] of byName) if (files.length > 1) add(`owner|${n}`, { where: files.join(', '), text: `${n} is defined in ${files.length} files` });
  // the baseline counts: an owner entry by files, a width entry by occurrences
  const count = (k, v) => (k.startsWith('owner|') ? v[0].text.match(/in (\d+) files/)[1] * 1 : v.length);
  const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
  if (process.argv.includes('--update')) {
    const keep = [...found.entries()].filter(([k]) => process.argv.includes('--init') || k in base);
    writeFileSync(BASELINE, JSON.stringify(Object.fromEntries(keep.sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, Math.min(count(k, v), process.argv.includes('--init') ? Infinity : base[k])])), null, 1) + '\n');
    console.log(`component-rules: baseline written, ${keep.length} entries`);
    process.exit(0);
  }
  if (process.argv.includes('--list')) for (const [k, v] of found) for (const b of v) console.log(`${b.where}  ${k.split('|')[k.startsWith('owner|') ? 0 : 1]}  ${b.text}`);
  const fresh = [...found].filter(([k, v]) => count(k, v) > (base[k] ?? 0));
  if (fresh.length) {
    for (const [k, v] of fresh) console.error(`${v.map((b) => b.where).join(' | ')}  ${k.startsWith('owner|') ? 'owner' : 'fixed-width'}  ${v[0].text}`);
    console.error(`\ncomponent-rules: ${fresh.length} new breach(es). One owner per component: import the shared one (@almash/kit first) or give a really different part its own specific name. Layouts adapt from 320px: no fixed width of ${MIN_FIXED_PX}px or more (use max-width, min(), %, grid), or mark a scroll box "adaptive-allow: reason".`);
    process.exit(1);
  }
  const owners = [...found.keys()].filter((k) => k.startsWith('owner|')).length;
  const stale = Object.keys(base).filter((k) => !found.has(k)).length;
  console.log(`component-rules: ok (${owners} components still defined twice and ${found.size - owners} fixed widths in the baseline${stale ? `, ${stale} fixed: run with --update to shrink it` : ''})`);
}
