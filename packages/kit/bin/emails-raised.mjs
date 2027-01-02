#!/usr/bin/env node
// REQ-150: an email that exists only as a template is an email nobody gets. This finds catalogue codes that no code path
// raises: not in a database function (the last definition counts), not in a server file. check-notification-registry.mjs
// runs it in every business's CI, so a template without a sender fails the build instead of standing in the registry as
// "wired". A reminder or notice that is really raised by another system goes in docs/notifications/not-raised.json with the
// reason: { "code": "why" }.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIR = /^(node_modules|\.next|dist|preview|templates|content|guides|tests?|e2e)$/;
const SKIP_FILE = /(\.test\.|\.spec\.|catalog|templates?\.|registry|samples?\.|variables\.|subjects?\.|email-names|labels?\.|learn_content|deck)/i;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (!SKIP_DIR.test(n)) walk(p, out); } else if (/\.sql$/.test(n) ? !/learn_content/.test(n) : /\.(ts|tsx|mjs)$/.test(n) && !SKIP_FILE.test(n)) out.push(p);
  }
  return out;
}

// a comment can end a quoted text on its own line (-- words$n$);): the closing mark stays
const noComments = (sql) => sql.replace(/^\s*--(?:(?!\$[a-z_0-9]*\$)[^\n])*/gm, '').replace(/\s--\s(?:(?!\$[a-z_0-9]*\$)[^'\n])*(?=\$[a-z_0-9]*\$|$)/gm, '');

const argCount = (args) => { const t = args.replace(/\([^()]*\)/g, '').trim(); return t ? (t.match(/,/g) ?? []).length + 1 : 0; };

/** The code that runs in the end: every function in its last definition with the patches made to THAT definition, and the
 *  do blocks. A patch lost because a later migration wrote the function again is therefore not counted. With `exact` a patch
 *  takes its old text out as well (bin/alert-links.mjs: a link that was corrected is gone); without it both texts count.
 *  `named` writes each function's name in front of its text. */
export function sqlBodies(files, { exact = false, named = false } = {}) {
  const last = new Map();
  const loose = [];
  for (const f of files) {
    const text = noComments(readFileSync(f, 'utf8'));
    const head = /alter\s+function\s+([a-z_.0-9]+)\s*(?:\([^;]*?\))?\s*rename\s+to\s+([a-z_0-9]+)|create\s+(?:or\s+replace\s+)?(?:function|procedure)\s+([a-z_.0-9]+)\s*\(|(?:patch_fn|patch_def)\s*\(\s*'([a-z_.0-9]+)\s*(\([^']*\))?'|\bdo\s+(\$[a-z_0-9]*\$)|(\$[a-z_0-9]*\$)/gi;
    let patched = null;
    let pair = [];
    const patchWith = (words) => {
      if (!exact) { last.set(patched, `${last.get(patched)}\n${words.join('\n')}`); return; }
      for (const w of words) {
        pair.push(w);
        if (pair.length < 2) continue;
        const body = last.get(patched);
        last.set(patched, body.includes(pair[0]) ? body.split(pair[0]).join(pair[1]) : `${body}\n${pair[1]}`);
        pair = [];
      }
    };
    for (let m = head.exec(text); m; m = head.exec(text)) {
      const [, from, to, name, patch, patchArgs, doTag, tag] = m;
      if (from) { // a wrapper keeps the older one under another name: both still run
        const schema = from.toLowerCase().split('.').slice(0, -1).join('.');
        for (const k of [...last.keys()]) if (k.startsWith(`${from.toLowerCase()}/`)) { last.set(`${schema ? `${schema}.` : ''}${to.toLowerCase()}/${k.split('/')[1]}`, last.get(k)); last.delete(k); }
      } else if (name) {
        const t = /\bas\s+(\$[a-z_0-9]*\$)/i.exec(text.slice(m.index));
        if (!t) break;
        const start = m.index + t.index + t[0].length;
        const end = text.indexOf(t[1], start);
        if (end < 0) break;
        const args = text.slice(m.index + m[0].length, m.index + t.index).split(/\)\s*(?:returns|language|as|security|stable|volatile|immutable)\b/i)[0];
        last.set(`${name.toLowerCase()}/${argCount(args)}`, text.slice(start, end));
        head.lastIndex = end + t[1].length;
        patched = null;
      } else if (patch) {
        pair = [];
        const key = `${patch.toLowerCase()}/${patchArgs ? argCount(patchArgs.slice(1, -1)) : 0}`;
        patched = last.has(key) ? key : [...last.keys()].find((k) => k.startsWith(`${patch.toLowerCase()}/`)) ?? null;
        // the old and new text in plain quotes ('' inside stands for one): without this a code that a patch raises looked never sent
        const plain = /^\s*(?:::\s*\w+)?\s*((?:,\s*'(?:[^']|'')*'\s*)+)/.exec(text.slice(m.index + m[0].length));
        if (plain) {
          const words = [...plain[1].matchAll(/'((?:[^']|'')*)'(?!')/g)].map((w) => w[1].replace(/''/g, "'"));
          if (patched) patchWith(words); else loose.push(words.join('\n'));
          head.lastIndex = m.index + m[0].length + plain[0].length;
        }
      } else { // a dollar quoted text: of a do block, or the old and new text of a patch
        const q = doTag ?? tag;
        const start = m.index + m[0].length;
        const end = text.indexOf(q, start);
        if (end < 0) break;
        const body = text.slice(start, end);
        if (!doTag && patched) patchWith([body]); else loose.push(body);
        head.lastIndex = end + q.length;
      }
    }
  }
  if (named) return [...[...last].map(([k, body]) => `;/*fn ${k.split('/')[0]}*/;${body}`), ...loose.map((body) => `;/*fn loose*/;${body}`)].join('\n');
  return [...last.values(), ...loose].join('\n');
}

/** Is the code used here as something to send, and not only compared with or listed? */
export function raisedIn(text, code) {
  const re = new RegExp(`['"\`]${code}['"\`]`, 'g');
  for (const m of text.matchAll(re)) {
    const before = text.slice(Math.max(0, m.index - 160), m.index);
    const near = before.slice(-60);
    if (/(<>|!=|!==|===|\bnot like|\blike)\s*$/.test(near)) continue;
    if (/(?:\bcode|\btemplate|\bt\.code|\bkind)\s*(?:=|(?:not\s+)?in\s*\()\s*(?:'[a-z0-9_]+'\s*,\s*)*$/i.test(before) && !/\bset\s+\w*\s*=\s*$/i.test(near)) continue;
    return true;
  }
  return false;
}

/** Beginnings of names put together in code: 'offer_' || v_kind, `offer_${kind}`. */
export function prefixes(text) {
  const out = new Set();
  for (const re of [/'([a-z][a-z0-9]*_(?:[a-z0-9]+_)*)'\s*\|\|/g, /`([a-z][a-z0-9]*_(?:[a-z0-9]+_)*)\$\{/g]) {
    for (const m of text.matchAll(re)) if (/(notif|notic|mail|'code'|code:|template|outbox|enqueue|_cev|event)[^;]{0,90}$/i.test(text.slice(Math.max(0, m.index - 110), m.index))) out.add(m[1]);
  }
  return out;
}

/** Ends of names put together in code: v_who || '_fix_details', with or without a key after it. */
export function suffixes(text) {
  return new Set([...text.matchAll(/\|\|\s*'(_[a-z0-9]+_[a-z0-9_]+)'/g)].map((m) => m[1]));
}

export function notRaised(root, codes, { sql = ['db/migrations'], src = ['src', 'emails'] } = {}) {
  const text = [
    sqlBodies(sql.flatMap((d) => walk(join(root, d))).sort()),
    ...src.flatMap((d) => walk(join(root, d))).map((f) => readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '')),
  ].join('\n');
  const pre = [...prefixes(text)];
  const suf = [...suffixes(text)];
  const listFile = join(root, 'docs/notifications/not-raised.json');
  const known = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {};
  const dead = [...codes].filter((c) => !raisedIn(text, c) && !pre.some((p) => c.startsWith(p)) && !suf.some((e) => c.endsWith(e)));
  return {
    dead: dead.filter((c) => !known[c]).sort(),
    stale: Object.keys(known).filter((c) => !dead.includes(c)).sort(),
    noReason: Object.keys(known).filter((c) => String(known[c]).trim().length < 15).sort(),
  };
}
