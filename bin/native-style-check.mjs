#!/usr/bin/env node
// The phone app's design rules (Almash REQ-117). Run from a brand repo root; it reads apps/*-native (App.tsx, index.ts, src):
//
//   almash-native-style            fails on any breach that is not in scripts/native-style.baseline.json
//   almash-native-style --report   counts by rule, never fails
//   almash-native-style --list     prints every breach
//   almash-native-style --update   shrinks the baseline (removes fixed entries); --update --init writes the first one
//
// Rules: docs/almash-port/design-surfaces.md. The web tokens each app must match are named in the kit's data/native-style.json
// (a brand overrides it with apps/<brand>-native/native-style.json). A line, or the line above it, with "style-allow: reason"
// is let through. TypeScript is taken from the app or the repo (every Expo TypeScript app has it); the kit adds no dependency.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BRAND_NAMES } from '../data/brand-names.mjs';

export const RULES = ['colour', 'token', 'type', 'touch', 'button', 'truncate', 'width', 'dash', 'label', 'brand', 'motion', 'allow-reason'];
const DATA = fileURLToPath(new URL('../data/native-style.json', import.meta.url));
const HIT = 44;
const MAX_WIDTH = 320;
// the kit's scale (src/native-app/rn/theme.tsx `type`); a theme file with its own `type` object adds its sizes
const SIZES = [13, 16, 17, 20, 26, 34];
const WEIGHTS = new Set(['400', '500', '600', '700', 'normal', 'bold']);
const FAMILIES = /^(monospace|Courier|Menlo|System)$/;
const TOUCHABLE = /^(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback|TouchableNativeFeedback)$/;
const ICON = /Icon|^Svg|^Path$|^Circle$|Glyph|^Ionicons$|^Feather$|^Material|^FontAwesome|^AntDesign$|^Entypo$/;

// the ways an app reads the phone's Reduce Motion setting (not Array.reduce); useStill is AdRunners' own hook over it
const REDUCE = /(?<![.\w])reduced?(Motion)?\b|\.reduce\b(?!\()|isReduceMotionEnabled|ReduceMotion|ReducedMotion|useStill\b/;

/** TypeScript from the first folder that has it, then from beside this file. */
export async function loadTs(dirs) {
  for (const d of [...dirs, dirname(fileURLToPath(import.meta.url))]) {
    try {
      const m = await import(pathToFileURL(createRequire(join(d, 'x.js')).resolve('typescript')).href);
      return m.default ?? m;
    } catch { /* try the next folder */ }
  }
  return null;
}

// ---- colours -----------------------------------------------------------------------------------------------------------
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const num = (s, full = 1) => (s.endsWith('%') ? (parseFloat(s) / 100) * full : parseFloat(s));
function oklch(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const gamma = (x) => clamp(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  return [gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
/** A CSS colour as [r, g, b, alpha], or null when it is not one this check reads. */
export function parseColour(v) {
  const s = String(v).trim().toLowerCase();
  if (s === 'white') return [255, 255, 255, 1];
  if (s === 'black') return [0, 0, 0, 1];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    const h = m[1].length < 6 ? [...m[1]].map((c) => c + c).join('') : m[1];
    if (h.length !== 6 && h.length !== 8) return null;
    const n = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return [...n, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  m = s.match(/^(rgba?|hsla?|oklch)\(([^)]*)\)$/);
  const p = (m ? m[2] : s).split(/[\s,/]+/).filter(Boolean);
  if (!m) return /^\d+ \d+ \d+$/.test(s) ? [...p.map(Number), 1] : null;
  if (p.length < 3) return null;
  const alpha = p[3] === undefined ? 1 : num(p[3]);
  if (m[1].startsWith('rgb')) return [...p.slice(0, 3).map((x) => clamp(num(x, 255))), alpha];
  if (m[1] === 'oklch') return [...oklch(num(p[0]), num(p[1], 0.4), parseFloat(p[2]) || 0), alpha];
  const h = parseFloat(p[0]), sat = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
  const f = (n) => { const k = (n + h / 30) % 12; return clamp(255 * (l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4), alpha];
}
export const sameColour = (a, b) => !!a && !!b && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) <= 3) && Math.abs(a[3] - b[3]) <= 0.02;

/** The custom properties of a stylesheet: { light: :root, dark: .dark or a dark media query }. */
export function cssTokens(css) {
  const out = { light: {}, dark: {} };
  const stack = [];
  let buf = '';
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch !== '{' && ch !== '}' && ch !== ';') { buf += ch; continue; }
    const t = buf.trim();
    buf = '';
    if (ch === '{') { stack.push(t); continue; }
    const at = t.indexOf(':');
    if (t.startsWith('--') && at > 0) {
      const sel = stack.at(-1) ?? '';
      const darkMedia = stack.some((s) => /prefers-color-scheme:\s*dark/.test(s));
      const mode = /^(html)?(\.dark|\[data-theme=['"]?dark['"]?\])$/.test(sel) || (darkMedia && sel === ':root') ? 'dark' : sel === ':root' && !darkMedia ? 'light' : null;
      if (mode) out[mode][t.slice(0, at).trim()] = t.slice(at + 1).trim();
    }
    if (ch === '}') stack.pop();
  }
  return out;
}
const resolveVar = (tokens, v, depth = 0) => {
  const m = v?.match(/^var\((--[\w-]+)\)$/);
  return m && depth < 8 ? resolveVar(tokens, tokens[m[1]], depth + 1) : v;
};

// ---- source ------------------------------------------------------------------------------------------------------------
function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (!/^(node_modules|dist|build|generated|\.expo|android|ios)$/.test(f)) yield* walk(p); }
    else if (/\.(tsx?|jsx?)$/.test(f) && !/\.test\.|\.d\.ts$/.test(f)) yield p;
  }
}
export const isThemeFile = (rel) => /(^|\/)src\/(theme|tokens|brand)\.tsx?$/.test(rel);
const isSharedUi = (rel) => /(^|[/-])ui\.tsx$|\/src\/ui\//i.test(rel);

/** Breaches in one source file: [{ rule, line, text }]. `own` is the brand key, `sizes` the allowed font sizes. */
export function checkSource(ts, src, rel, { own = '', sizes = SIZES, theme = isThemeFile(rel) } = {}) {
  const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, /\.[tj]sx$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = src.split('\n');
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line;
  const out = [];
  const add = (rule, n, text) => {
    const i = lineOf(n);
    const allow = [lines[i], lines[i - 1]].map((l) => l?.match(/style-allow(?::[ \t]*([^*}\n]*))?/)).find(Boolean);
    if (allow && (allow[1] ?? '').trim().length >= 3) return;
    if (allow) out.push({ rule: 'allow-reason', line: i + 1, text: 'style-allow needs a reason' });
    out.push({ rule, line: i + 1, text: (text ?? n.getText(sf)).replace(/\s+/g, ' ').slice(0, 90) });
  };
  const styles = new Map(); // "s.name" -> object literal, from StyleSheet.create
  const collect = (n) => {
    if (ts.isVariableDeclaration(n) && n.initializer && ts.isCallExpression(n.initializer) && /StyleSheet\.create$/.test(n.initializer.expression.getText(sf))) {
      const o = n.initializer.arguments[0];
      if (o && ts.isObjectLiteralExpression(o)) for (const p of o.properties) if (ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer)) styles.set(`${n.name.getText(sf)}.${p.name.getText(sf)}`, p.initializer);
    }
    ts.forEachChild(n, collect);
  };
  collect(sf);

  const tag = (el) => (ts.isJsxElement(el) ? el.openingElement : el).tagName.getText(sf);
  const attrs = (el) => (ts.isJsxElement(el) ? el.openingElement : el).attributes.properties;
  const attr = (el, name) => attrs(el).find((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
  const attrValue = (a) => (a?.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : a?.initializer);
  /** The merged style properties of an element: name -> expression. */
  const styleOf = (el) => {
    const merged = new Map();
    const take = (e) => {
      if (!e) return;
      if (ts.isObjectLiteralExpression(e)) for (const p of e.properties) { if (ts.isPropertyAssignment(p)) merged.set(p.name.getText(sf), p.initializer); else if (ts.isSpreadAssignment(p)) take(p.expression); }
      else if (ts.isPropertyAccessExpression(e)) take(styles.get(e.getText(sf)));
      else if (ts.isArrayLiteralExpression(e)) e.elements.forEach(take);
      else if (ts.isArrowFunction(e) && !ts.isBlock(e.body)) take(e.body);
      else if (ts.isParenthesizedExpression(e)) take(e.expression);
      else if (ts.isBinaryExpression(e)) take(e.right);
    };
    take(attrValue(attr(el, 'style')));
    return merged;
  };
  const literal = (e) => (!e ? undefined : ts.isNumericLiteral(e) ? Number(e.text) : ts.isStringLiteralLike(e) ? e.text : e.getText(sf) === 'HIT' ? HIT : undefined);
  const literals = (e) => (!e ? [] : ts.isConditionalExpression(e) ? [...literals(e.whenTrue), ...literals(e.whenFalse)] : ts.isAsExpression(e) || ts.isParenthesizedExpression(e) ? literals(e.expression) : literal(e) === undefined ? [] : [literal(e)]);
  const inStyle = (n) => {
    for (let p = n.parent; p; p = p.parent) {
      if (ts.isJsxAttribute(p)) return /style$/i.test(p.name.getText(sf));
      if (ts.isCallExpression(p) && /StyleSheet\.create$/.test(p.expression.getText(sf))) return true;
    }
    return false;
  };
  const colourKey = (n) => {
    for (let p = n.parent; p; p = p.parent) {
      if (ts.isPropertyAssignment(p) || ts.isJsxAttribute(p)) return p.name.getText(sf);
      if (!ts.isConditionalExpression(p) && !ts.isJsxExpression(p) && !ts.isParenthesizedExpression(p) && !ts.isBinaryExpression(p)) return '';
    }
    return '';
  };
  const copy = (n, text) => {
    if (/[\u2013\u2014]/.test(text)) add('dash', n, text.trim());
    for (const [k, re] of Object.entries(BRAND_NAMES)) if (k !== own && re.test(text)) add('brand', n, text.trim());
  };
  const elements = (el) => (ts.isJsxElement(el) || ts.isJsxFragment(el) ? el.children : []);
  /** Whether a touchable's content is certainly without words: only icons, images, views and symbols. */
  const wordless = (n) => {
    if (ts.isJsxText(n)) return !/[\p{L}\p{N}]/u.test(n.text);
    if (ts.isJsxExpression(n)) return !n.expression || wordless(n.expression);
    if (ts.isStringLiteralLike(n)) return !/[\p{L}\p{N}]/u.test(n.text);
    if (ts.isParenthesizedExpression(n)) return wordless(n.expression);
    if (ts.isConditionalExpression(n)) return wordless(n.whenTrue) && wordless(n.whenFalse);
    if (ts.isBinaryExpression(n)) return n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && wordless(n.right);
    if (n.kind === ts.SyntaxKind.NullKeyword) return true;
    if (ts.isJsxFragment(n)) return n.children.every(wordless);
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
      const t = tag(n);
      if (attr(n, 'accessibilityLabel') || attr(n, 'alt')) return false;
      return (/^(View|Text|Image|ActivityIndicator)$/.test(t) || ICON.test(t)) && elements(n).every(wordless);
    }
    return false; // a name or a call: it may well be words
  };

  const isJsx = (n) => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n);
  let animated = null;
  const visit = (n) => {
    if (ts.isImportDeclaration(n)) {
      const b = n.importClause?.namedBindings;
      if (n.moduleSpecifier.text === 'react-native' && b && ts.isNamedImports(b)) for (const e of b.elements) if (e.name.text === 'Button') add('button', e, "react-native's Button: use the shared Button (@almash/kit/native-app/ui)");
      return;
    }
    if (ts.isExportDeclaration(n)) return;
    if (ts.isStringLiteralLike(n) || n.kind === ts.SyntaxKind.TemplateHead || n.kind === ts.SyntaxKind.TemplateMiddle || n.kind === ts.SyntaxKind.TemplateTail) {
      const v = n.text;
      copy(n, v);
      if (!theme) {
        const key = ts.isStringLiteralLike(n) ? colourKey(n) : '';
        const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);
        const fn = /\b(rgba?|hsla?|oklch)\(\s*[\d.]/i.test(v);
        const named = /color$|^(fill|stroke|tint)$/i.test(key) && /^(white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|navy|teal|silver|gold)$/i.test(v);
        // black for a shadow, and see-through black for the scrim behind a sheet, are the same in every brand
        const neutral = /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/.test(v) || (key === 'shadowColor' && /^(#000|#000000|black)$/i.test(v));
        if ((hex || fn || named) && !neutral) add('colour', n, `${key ? `${key}: ` : ''}${v}`);
      }
    } else if (ts.isJsxText(n)) copy(n, n.text);
    else if (ts.isPropertyAssignment(n) && !theme) {
      const k = n.name.getText(sf);
      if (k === 'fontSize') for (const v of literals(n.initializer)) { if (typeof v === 'number' && !sizes.includes(v)) add('type', n); }
      if (k === 'fontWeight') for (const v of literals(n.initializer)) { if (!WEIGHTS.has(String(v))) add('type', n); }
      if (k === 'fontFamily') for (const v of literals(n.initializer)) { if (typeof v === 'string' && !FAMILIES.test(v)) add('type', n); }
      if ((k === 'width' || k === 'minWidth') && literal(n.initializer) >= MAX_WIDTH && inStyle(n)
        && !n.parent.properties.some((p) => p.name?.getText(sf) === 'maxWidth')) add('width', n);
    } else if (ts.isCallExpression(n) && /^(Animated\.(timing|spring|loop|decay)|withTiming|withSpring|LayoutAnimation\.\w+(\.\w+)?)$/.test(n.expression.getText(sf))) animated ??= n;
    if (ts.isJsxAttribute(n) && n.name.getText(sf) === 'animationType' && literals(attrValue(n)).some((v) => v === 'slide' || v === 'fade')) add('motion', n, `${n.getText(sf)} moves even with Reduce Motion on`);

    if (isJsx(n)) {
      const t = tag(n);
      const open = ts.isJsxElement(n) ? n.openingElement : n;
      const spread = attrs(n).some((a) => ts.isJsxSpreadAttribute(a));
      if (TOUCHABLE.test(t) || t === 'Pressy') {
        const named = ['accessibilityLabel', 'aria-label', 'accessibilityLabelledBy', 'label'].some((a) => attr(n, a));
        const hidden = attr(n, 'accessible')?.initializer?.getText(sf) === '{false}';
        if (!named && !hidden && !spread && elements(n).every(wordless)) add('label', open, `<${t}> has no words and no accessibilityLabel`);
      }
      if (TOUCHABLE.test(t)) {
        const style = styleOf(n);
        const slopAttr = attr(n, 'hitSlop');
        const slopValue = attrValue(slopAttr);
        const slop = !slopAttr ? 0 : slopValue && ts.isObjectLiteralExpression(slopValue)
          ? Math.min(...slopValue.properties.map((p) => literal(p.initializer) ?? HIT), HIT) : literal(slopValue) ?? HIT;
        for (const [a, b] of [['height', 'minHeight'], ['width', 'minWidth']]) {
          const sized = [a, b].map((k) => literal(style.get(k))).filter((v) => typeof v === 'number');
          if (sized.length && Math.max(...sized) + 2 * slop < HIT) { add('touch', open, `<${t}> ${a} ${Math.max(...sized)}${slop ? ` + hitSlop ${slop}` : ''}, under ${HIT}`); break; }
        }
        const role = attrValue(attr(n, 'accessibilityRole'))?.text;
        const picks = /^(tab|radio|checkbox|switch|link|menuitem|combobox|image)$/.test(role ?? '') || /selected|checked|expanded/.test(attr(n, 'accessibilityState')?.getText(sf) ?? '');
        if (!picks && !isSharedUi(rel)) {
          let kids = elements(n).filter((c) => !(ts.isJsxText(c) && !c.text.trim()) && !(ts.isJsxExpression(c) && !c.expression));
          let filled = style.has('backgroundColor');
          if (kids.length === 1 && ts.isJsxElement(kids[0]) && tag(kids[0]) === 'View') { filled ||= styleOf(kids[0]).has('backgroundColor'); kids = kids[0].children.filter((c) => !(ts.isJsxText(c) && !c.text.trim())); }
          if (filled && kids.length === 1 && isJsx(kids[0]) && tag(kids[0]) === 'Text') add('button', open, `<${t}> drawn as a button: use the shared Button`);
        }
      }
      if (t === 'Text' && ts.isJsxElement(n) && literal(attrValue(attr(n, 'numberOfLines'))) === 1 && !attr(n, 'ellipsizeMode') && !spread
        && n.children.some((c) => ts.isJsxExpression(c) && c.expression && !ts.isStringLiteralLike(c.expression))) {
        const style = styleOf(n);
        let parent = n.parent;
        while (parent && !ts.isJsxElement(parent)) parent = parent.parent;
        if (parent && literal(styleOf(parent).get('flexDirection')) === 'row' && !['flex', 'flexShrink', 'width', 'maxWidth'].some((k) => style.has(k)))
          add('truncate', open, 'one-line Text in a row with no flexShrink: long content pushes off the screen');
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (animated && !REDUCE.test(src)) add('motion', animated, `${animated.expression.getText(sf)} with no reduced motion check`);
  return out;
}

// ---- theme tokens ------------------------------------------------------------------------------------------------------
/** The colours of a theme file: { light: { name: [value, line] }, dark: ... }, plus the sizes of its own `type` object. */
export function themeTokens(ts, src) {
  const sf = ts.createSourceFile('theme.ts', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const vars = new Map();
  const out = { light: {}, dark: {}, sizes: [] };
  const bare = (e) => (e && (ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || ts.isSatisfiesExpression?.(e)) ? bare(e.expression) : e);
  const obj = (e) => { const v = bare(e); return v && ts.isIdentifier(v) ? obj(vars.get(v.text)) : v && ts.isObjectLiteralExpression(v) ? v : null; };
  const fill = (o, into) => {
    for (const p of o?.properties ?? []) {
      if (ts.isSpreadAssignment(p)) fill(obj(p.expression), into);
      else if (ts.isPropertyAssignment(p) && ts.isStringLiteralLike(p.initializer)) into[p.name.getText(sf)] = [p.initializer.text, sf.getLineAndCharacterOfPosition(p.getStart(sf)).line + 1];
    }
  };
  const sizesIn = (n) => { if (ts.isNumericLiteral(n)) out.sizes.push(Number(n.text)); ts.forEachChild(n, sizesIn); };
  const visit = (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      vars.set(n.name.text, n.initializer);
      if (n.name.text === 'type') sizesIn(n.initializer);
    }
    if (ts.isObjectLiteralExpression(n)) for (const p of n.properties) {
      const k = p.name?.getText(sf);
      if (k === 'light' || k === 'dark') fill(obj(ts.isShorthandPropertyAssignment(p) ? p.name : p.initializer), out[k]);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Theme tokens that differ from the web tokens they are mapped to. */
export function compareTokens(native, web, mapping) {
  const out = [];
  for (const mode of ['light', 'dark']) for (const [name, spec] of Object.entries(mapping[mode] ?? {})) {
    const [value, line] = native[mode]?.[name] ?? [];
    const prop = [spec].flat()[0];
    const tokens = { ...web.light, ...(mode === 'dark' ? web.dark : {}) };
    const want = resolveVar(tokens, tokens[prop]);
    if (value === undefined) out.push({ line: 1, text: `${mode}.${name}: not in the theme file` });
    else if (want === undefined) out.push({ line, text: `${mode}.${name}: ${prop} is not in the web tokens` });
    else if (!sameColour(parseColour(value), parseColour(want))) {
      const c = parseColour(want);
      out.push({ line, text: `${mode}.${name} ${value} is not the web's ${prop} ${c ? `#${c.slice(0, 3).map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()}${c[3] < 1 ? ` at ${c[3]}` : ''}` : want}` });
    }
  }
  return out;
}

/** Every breach in the repo at `root`: [{ app, rule, file, line, text }]. */
export async function scan(root, { apps } = {}) {
  const dir = join(root, 'apps');
  const found = [];
  const names = apps ?? (existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('-native')) : []);
  const defaults = JSON.parse(readFileSync(DATA, 'utf8'));
  for (const app of names) {
    const base = join(dir, app);
    const ts = await loadTs([base, root]);
    if (!ts) throw new Error(`typescript is not installed in ${app} or the repo root: run npm ci first`);
    const own = app.replace(/-native$/, '');
    const rel = (f) => relative(root, f).replace(/\\/g, '/');
    const override = join(base, 'native-style.json');
    const config = existsSync(override) ? JSON.parse(readFileSync(override, 'utf8')) : defaults[app];
    const files = [...['App.tsx', 'index.ts'].map((f) => join(base, f)).filter((f) => existsSync(f)), ...walk(join(base, 'src'))];
    const themeFile = [config?.theme, 'src/theme.ts', 'src/theme.tsx', 'src/brand.ts'].filter(Boolean).map((f) => join(base, f))
      .find((f) => existsSync(f) && Object.keys(themeTokens(ts, readFileSync(f, 'utf8')).light).length);
    const native = themeFile ? themeTokens(ts, readFileSync(themeFile, 'utf8')) : null;
    const add = (file, list) => found.push(...list.map((b) => ({ app, file, ...b })));
    if (!config) add(rel(base), [{ rule: 'token', line: 1, text: `no web token mapping: add apps/${app}/native-style.json` }]);
    else if (!native) add(rel(base), [{ rule: 'token', line: 1, text: 'no theme file with light colours (src/theme.ts)' }]);
    else {
      const css = [config.css].flat().map((f) => join(root, f));
      const gone = css.filter((f) => !existsSync(f));
      if (gone.length) add(rel(base), [{ rule: 'token', line: 1, text: `web tokens file missing: ${gone.map(rel).join(', ')}` }]);
      else add(rel(themeFile), compareTokens(native, cssTokens(css.map((f) => readFileSync(f, 'utf8')).join('\n')), config).map((b) => ({ rule: 'token', ...b })));
    }
    const sizes = [...SIZES, ...(native?.sizes ?? [])];
    for (const f of files) add(rel(f), checkSource(ts, readFileSync(f, 'utf8'), rel(f), { own, sizes, theme: f === themeFile || isThemeFile(rel(f)) }));
  }
  return found;
}

export const countByRule = (found) => Object.fromEntries(RULES.map((r) => [r, found.filter((b) => b.rule === r).length]));
const keyOf = (b) => `${b.file}|${b.rule}|${createHash('sha1').update(b.text).digest('hex').slice(0, 12)}`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  const flag = (f) => process.argv.includes(f);
  let found;
  try { found = await scan(root); } catch (e) { console.error(`native-style: ${e.message}`); process.exit(2); }
  const show = (b) => console.log(`${b.file}:${b.line}  ${b.rule}  ${b.text}`);
  if (flag('--list')) found.forEach(show);
  if (flag('--report')) {
    for (const [r, n] of Object.entries(countByRule(found))) console.log(`${r.padEnd(13)}${n}`);
    console.log(`${'total'.padEnd(13)}${found.length}`);
    process.exit(0);
  }
  const path = join(root, 'scripts/native-style.baseline.json');
  const base = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const counts = new Map();
  for (const b of found) counts.set(keyOf(b), [...(counts.get(keyOf(b)) ?? []), b]);
  if (flag('--update')) {
    const keep = [...counts].filter(([k]) => flag('--init') || k in base).sort(([a], [b]) => a.localeCompare(b));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(Object.fromEntries(keep.map(([k, v]) => [k, flag('--init') ? v.length : Math.min(v.length, base[k])])), null, 1)}\n`);
    console.log(`native-style: baseline written, ${keep.length} entries`);
    process.exit(0);
  }
  const fresh = [...counts].filter(([k, v]) => v.length > (base[k] ?? 0)).flatMap(([, v]) => v);
  if (fresh.length) {
    fresh.forEach(show);
    console.error(`\nnative-style: ${fresh.length} breach(es) of the phone app design rules (docs/almash-port/design-surfaces.md). Fix them, or mark a line "style-allow: reason".`);
    process.exit(1);
  }
  const stale = Object.keys(base).filter((k) => !counts.has(k)).length;
  console.log(`native-style: ok (${found.length} old breaches in the baseline${stale ? `, ${stale} fixed: run with --update to shrink it` : ''})`);
}
