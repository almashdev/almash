// PostCSS plugin, last in the list: styles for browsers that do not know @layer (before Chrome 99, Safari 15.4 and
// Firefox 97). They drop every rule inside a layer, and Tailwind 4 puts all of its rules in layers.
//   postcss.config.mjs: plugins: { '@tailwindcss/postcss': {}, '@almash/kit/css/old-browsers': {} }
// Each layer block is followed by a copy of its rules outside the layer, inside `@supports not (height: 100dvh)`. Every
// browser that knows dvh also knows layers, so a current browser skips the copy and its styles stay as they were.
// The copy keeps the source order, which is the layer order Tailwind writes.

/** `:where(X)` as plain X where that means the same: the selector ends there, or starts there. Unknown before Chrome 88. */
function plainWhere(selector) {
  const at = selector.indexOf(':where(');
  if (at !== 0 || !selector.endsWith(')') || selector.includes(',')) return selector;
  let depth = 0;
  for (let i = 6; i < selector.length; i++) {
    if (selector[i] === '(') depth++;
    else if (selector[i] === ')' && --depth === 0) return i === selector.length - 1 ? selector.slice(7, -1) : selector;
  }
  return selector;
}

// `padding-inline` and its like are unknown before Chrome 87 and Safari 14.1. Every brand reads left to right.
// The small and large screen heights (svh, dvh, lvh) are as old as dvh itself: plain vh.
const SIDES = { inline: ['left', 'right'], block: ['top', 'bottom'] };
function olderNames(decl) {
  decl.value = decl.value.replace(/(\d)[sdl]vh\b/g, '$1vh');
  const m = /^(padding|margin|inset)-(inline|block)$/.exec(decl.prop);
  if (!m || /\s(?![^(]*\))/.test(decl.value.trim())) return;
  for (const side of SIDES[m[2]]) decl.cloneBefore({ prop: m[1] === 'inset' ? side : `${m[1]}-${side}` });
  decl.remove();
}

function oldBrowsers() {
  return {
    postcssPlugin: 'almash-old-browsers',
    OnceExit(root, { AtRule }) {
      const layers = [];
      root.walkAtRules('layer', (at) => { if (at.nodes) layers.push(at); });
      for (const layer of layers) {
        // a layer inside another layer is copied with the outer one
        let up = layer.parent;
        while (up && !(up.type === 'atrule' && up.name === 'layer')) up = up.parent;
        if (up) continue;
        const copy = new AtRule({ name: 'supports', params: 'not (height: 100dvh)', source: layer.source });
        copy.append(layer.clone().nodes);
        copy.walkAtRules('layer', (at) => { if (at.nodes) at.replaceWith(at.nodes); else at.remove(); });
        // Tailwind gives its variables a start value only in browsers it knows to lack @property: here always
        if (layer.params === 'properties') copy.walkAtRules('supports', (at) => { if (at.nodes) at.replaceWith(at.nodes); });
        copy.walkDecls(olderNames);
        copy.walkRules((rule) => {
          if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
          const all = rule.selectors.map(plainWhere);
          // one unknown part makes a browser drop the whole list, so ::backdrop gets a rule of its own
          const rest = all.filter((s) => !s.includes('::backdrop'));
          if (rest.length && rest.length < all.length) {
            const own = rule.cloneAfter();
            own.selectors = all.filter((s) => s.includes('::backdrop'));
            rule.selectors = rest;
          } else if (all.some((s, i) => s !== rule.selectors[i])) rule.selectors = all;
        });
        if (copy.nodes?.length) layer.after(copy);
      }
    }
  };
}
oldBrowsers.postcss = true;
export default oldBrowsers;
