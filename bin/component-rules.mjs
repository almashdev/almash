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
//   ad-name      a class name that starts with "ad-". Ad blockers hide such names (.ad-card, .ad-head, .ad-table...), so the page looks
//                empty although its data loaded. Portal pages use "adm-". Ids, test ids, slugs and other text are not looked at.
//   dead-pattern a box whose pattern="..." no browser accepts: in [ ] a browser wants / and a - at the end written \/ and \-. It drops
//                the whole rule without a word to the person, so a wrong value is sent. Found by the full simulation (REQ-149).
//   client-value a page or part without 'use client' that imports a list, a string or a helper function from a 'use client' file. On the
//                server it is a reference, not the value: the page breaks or a class attribute holds function text, and the build and the
//                types are fine. Keep the value in a plain .ts file. No baseline: it always fails.
//   placeholder-icon  the site builder's own logo left in public/ or src/app as the tab, phone or share icon (Almash REQ-090).
//                Put the brand's real logo there. It has no baseline: it always fails.
//   select-search  a site with a <select> whose root layout does not mount <SelectSearch /> (@almash/kit/select): its lists cannot be
//                searched. It has no baseline: it always fails.
// A line (or the line above it) with "adaptive-allow" and a reason is let through: a table that scrolls in its own box, a drawing.
import ts from 'typescript';
import { readFileSync, realpathSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, basename, dirname } from 'node:path';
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

/** Patterns of a box that a browser throws away (it reads them with the v flag): [{ line, text }]. Exported for the unit test. */
export function deadPatterns(src) {
  const out = [];
  for (const m of src.matchAll(/\spattern=(?:"([^"]*)"|\{\s*(?:'([^'\n]*)'|"([^"\n]*)")\s*\})/g)) {
    const text = m[1] ?? (m[2] ?? m[3]).replace(/\\\\/g, '\\');
    try { new RegExp(`^(?:${text})$`, 'v'); } catch { out.push({ line: src.slice(0, m.index).split('\n').length, text }); }
  }
  return out;
}

/** Class names an ad blocker hides ("ad-..."), in a stylesheet (css) or a component or class map (tsx, ts): [{ line, text }]. In code: any
 *  such name inside a className, and elsewhere only a name no plain word has the form of (ad-b--red, ad-tile__v). Exported for the unit test. */
export function adNames(src, kind) {
  const out = [];
  if (kind === 'css') {
    const plain = src.replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)/g, (m) => m.replace(/[^\n]/g, ' '));
    for (const m of plain.matchAll(/\.(ad-[\w-]+)/g)) out.push({ line: plain.slice(0, m.index).split('\n').length, text: m[1] });
    return out;
  }
  const sf = ts.createSourceFile('x.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visit = (n, inClass) => {
    if (ts.isJsxAttribute(n)) {
      const name = n.name.getText(sf);
      if (!/^(className|class)$/.test(name) && /^(id|htmlFor|data-.*|aria-.*|href|src|name)$/.test(name)) return;
      inClass = /^(className|class)$/.test(name);
    } else if (inClass && ts.isBinaryExpression(n) && /^[!=]==?$/.test(n.operatorToken.getText(sf))) return;
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) for (const t of n.text.split(/\s+/)) {
      if (/^ad-[\w-]*$/.test(t) && (inClass || /^ad-\w+(--|__)\w/.test(t))) out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, text: t });
    }
    ts.forEachChild(n, (c) => visit(c, inClass));
  };
  visit(sf, false);
  return out;
}

/** Can every drop-down of the site be searched? files: { path: text }. Gives the layout that lacks it, or null. Exported for the unit test. */
export function noSelectSearch(files) {
  const all = Object.entries(files), tags = (f, tag) => {
    if (!files[f].includes(`<${tag}`)) return 0;
    let n = 0;
    const visit = (x) => { if ((ts.isJsxOpeningElement(x) || ts.isJsxSelfClosingElement(x)) && x.tagName.getText() === tag) n++; ts.forEachChild(x, visit); };
    visit(ts.createSourceFile(f, files[f], ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
    return n;
  };
  if (!all.some(([f]) => tags(f, 'select'))) return null;
  // a layout may draw <html> more than once (a white-label store): each one needs it
  for (const [f] of all) if (/(^|\/)layout\.tsx$/.test(f) && tags(f, 'html') > tags(f, 'SelectSearch')) return f;
  return all.some(([f]) => tags(f, 'SelectSearch')) ? null : 'src/app/layout.tsx';
}

const IS_CLIENT = /^\s*(?:\/\/.*\n\s*|\/\*[\s\S]*?\*\/\s*)*['"]use client['"]/;
/** The values (not components, not types) a server file imports from 'use client' files. rel is the file's path from the app root,
 *  '@/' is src/, read(path) gives a file's text or null. Exported for the unit test. */
export function clientValues(rel, src, read) {
  if (IS_CLIENT.test(src)) return [];
  const out = [];
  for (const m of src.matchAll(/import\s+(?:[\w$]+\s*,\s*)?\{([^}]+)\}\s*from\s+['"]((?:@\/|\.)[^'"]+)['"]/g)) {
    const at = m[2].startsWith('@/') ? `src/${m[2].slice(2)}` : join(dirname(rel), m[2]);
    const from = ['', '.tsx', '.ts', '/index.tsx', '/index.ts'].map((e) => (e || /\.tsx?$/.test(at) ? read(at + e) : null)).find((x) => x != null);
    if (!from || !IS_CLIENT.test(from)) continue;
    for (const raw of m[1].split(',')) {
      const n = raw.trim().split(/\s+as\s+/)[0];
      // a name like Act or SelfForm is a component: a server page may render it
      if (!n || n.startsWith('type ') || /^[A-Z]\w*[a-z]/.test(n) || new RegExp(`export (type|interface) ${n}\\b`).test(from)) continue;
      out.push(n);
    }
  }
  return out;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const icons = ['public', 'src/app'].flatMap((d) => (existsSync(join(WEB, d)) ? readdirSync(join(WEB, d)).map((f) => join(d, f)) : []))
    .filter((f) => /\.(png|svg|ico)$/.test(f) && isPlaceholderIcon(readFileSync(join(WEB, f))));
  if (icons.length) {
    console.error(`component-rules: placeholder-icon  ${icons.join(', ')}  the site builder's logo, not the brand's. Put the brand's real logo there.`);
    process.exit(1);
  }
  const bare = noSelectSearch(Object.fromEntries([...walk(join(WEB, 'src'), '.tsx')].map((f) => [relative(WEB, f), readFileSync(f, 'utf8')])));
  if (bare) {
    console.error(`component-rules: select-search  ${bare}  people cannot search the site's drop-down lists. In every <body>: <SelectSearch /> from '@almash/kit/select', and import '@almash/kit/select/select.css'.`);
    process.exit(1);
  }
  const byName = new Map(); // component name -> files
  const found = new Map(); // key -> [{ where, text }]
  const add = (k, w) => found.set(k, [...(found.get(k) ?? []), w]);
  const refs = [];
  const read = (p) => { const f = join(WEB, p); return existsSync(f) && statSync(f).isFile() ? readFileSync(f, 'utf8') : null; };
  for (const f of walk(join(WEB, 'src'), '.tsx')) {
    const rel = relative(WEB, f);
    const src = readFileSync(f, 'utf8');
    for (const n of clientValues(rel, src, read)) refs.push(`${rel}: ${n}`);
    if (!ROUTE.test(basename(f))) for (const n of new Set(componentNames(src, rel))) byName.set(n, [...(byName.get(n) ?? []), rel]);
    for (const b of deadPatterns(src)) add(`${rel}|dead-pattern|${b.text}`, { where: `${rel}:${b.line}`, text: b.text });
    if (!WIDTH_EXEMPT.test(rel)) for (const b of fixedWidths(src, 'tsx')) add(`${rel}|fixed-width|${createHash('sha1').update(b.text).digest('hex').slice(0, 12)}`, { where: `${rel}:${b.line}`, text: b.text });
  }
  for (const ext of ['.css', '.tsx', '.ts']) for (const f of walk(join(WEB, 'src'), ext)) {
    const rel = relative(WEB, f);
    for (const b of adNames(readFileSync(f, 'utf8'), ext.slice(1))) add(`${rel}|ad-name|${b.text}`, { where: `${rel}:${b.line}`, text: b.text });
  }
  for (const f of walk(join(WEB, 'src'), '.css')) {
    const rel = relative(WEB, f);
    if (WIDTH_EXEMPT.test(rel)) continue;
    for (const b of fixedWidths(readFileSync(f, 'utf8'), 'css')) add(`${rel}|fixed-width|${createHash('sha1').update(b.text).digest('hex').slice(0, 12)}`, { where: `${rel}:${b.line}`, text: b.text });
  }
  for (const [n, files] of byName) if (files.length > 1) add(`owner|${n}`, { where: files.join(', '), text: `${n} is defined in ${files.length} files` });
  // the baseline counts: an owner entry by files, a width or a name entry by occurrences
  const rule = (k) => (k.startsWith('owner|') ? 'owner' : k.split('|')[1]);
  const count = (k, v) => (k.startsWith('owner|') ? v[0].text.match(/in (\d+) files/)[1] * 1 : v.length);
  const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
  if (process.argv.includes('--update')) {
    const keep = [...found.entries()].filter(([k]) => process.argv.includes('--init') || k in base);
    writeFileSync(BASELINE, JSON.stringify(Object.fromEntries(keep.sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, Math.min(count(k, v), process.argv.includes('--init') ? Infinity : base[k])])), null, 1) + '\n');
    console.log(`component-rules: baseline written, ${keep.length} entries`);
    process.exit(0);
  }
  if (process.argv.includes('--list')) for (const [k, v] of found) for (const b of v) console.log(`${b.where}  ${rule(k)}  ${b.text}`);
  if (refs.length) {
    console.error(`${refs.join('\n')}\n\ncomponent-rules: a server file imports a value from a 'use client' file (client-value). Move the value to a plain .ts file.`);
    process.exit(1);
  }
  const fresh = [...found].filter(([k, v]) => count(k, v) > (base[k] ?? 0));
  if (fresh.length) {
    for (const [k, v] of fresh) console.error(`${v.map((b) => b.where).join(' | ')}  ${rule(k)}  ${v[0].text}`);
    console.error(`\ncomponent-rules: ${fresh.length} new breach(es). One owner per component: import the shared one (@almash/kit first) or give a really different part its own specific name. Layouts adapt from 320px: no fixed width of ${MIN_FIXED_PX}px or more (use max-width, min(), %, grid), or mark a scroll box "adaptive-allow: reason".`);
    if (fresh.some(([k]) => rule(k) === 'dead-pattern')) console.error('dead-pattern: no browser accepts this pattern, so the box checks nothing. Inside [ ] write \\/ for / and \\- for a dash that is no range.');
    if (fresh.some(([k]) => rule(k) === 'ad-name')) console.error('ad-name: ad blockers hide class names that start with "ad-": use "adm-" (the kit\'s own names are adm- since 0.50.0: adm-card, adm-table, adm-b).');
    process.exit(1);
  }
  const n = (r) => [...found.keys()].filter((k) => rule(k) === r).length;
  const stale = Object.keys(base).filter((k) => !found.has(k)).length;
  console.log(`component-rules: ok (${n('owner')} components still defined twice and ${n('fixed-width')} fixed widths in the baseline${stale ? `, ${stale} fixed: run with --update to shrink it` : ''})`);
}
