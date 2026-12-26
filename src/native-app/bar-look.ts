// What a button of the bar looks like, by its name in the map or by the words a page gives it: Apple's own symbol on an
// iPhone (sf), the kit's line icon on Android (rn/TabIcon.tsx). No symbol: the words themselves stand in the bar. Pure.
export type Look = { label?: string; sf?: string; icon?: string };
const KEYS: Record<string, Look> = {
  call: { label: 'Call', sf: 'phone', icon: 'phone' }, callthem: { label: 'Call', sf: 'phone', icon: 'phone' }, message: { label: 'Message', sf: 'message', icon: 'chat' },
  create: { label: 'New', sf: 'plus', icon: 'plus' }, search: { label: 'Search', sf: 'magnifyingglass', icon: 'search' }, filter: { label: 'Filter', sf: 'line.3.horizontal.decrease', icon: 'filter' },
  alerts: { label: 'Alerts', sf: 'bell', icon: 'bell' }, account: { label: 'Account', sf: 'person.crop.circle', icon: 'person' }, share: { label: 'Share', sf: 'square.and.arrow.up', icon: 'share' },
  cart: { label: 'Cart', sf: 'cart', icon: 'cart' }, help: { label: 'Help', sf: 'questionmark.circle', icon: 'help' }, portals: { label: 'Switch portal', sf: 'arrow.left.arrow.right', icon: 'swap' }
};
const WORDS: [RegExp, string, string][] = [
  [/^(add|new|start|log|make|write|invite|create)\b/i, 'plus', 'plus'],
  [/^(send|email|reply)\b/i, 'paperplane', 'mail'],
  [/^(edit|change|rename)\b/i, 'pencil', 'pencil'],
  [/^refresh\b/i, 'arrow.clockwise', 'refresh'],
  [/^(done|publish|approve|save|accept)\b/i, 'checkmark', 'tick'],
  [/^(filter|show|sort)\b/i, 'line.3.horizontal.decrease', 'filter'],
  [/^(search|find)\b/i, 'magnifyingglass', 'search'],
  [/calendar|week|date/i, 'calendar', 'calendar'],
  [/profile|contact|client|customer/i, 'person', 'person'],
  [/document|agreement|invoice|statement/i, 'doc.text', 'file'],
  [/payment|deposit|money|pay\b/i, 'dollarsign.circle', 'money'],
  [/setting|reminder/i, 'gearshape', 'settings'],
  [/^(cancel|close|decline)\b/i, 'xmark.circle', 'close']
];
/** A button by its key first, then by its words. What the brand or the page says itself always counts over this. */
export function lookOf(key: string, label = ''): Look {
  if (KEYS[key]) return KEYS[key];
  const hit = WORDS.find(([re]) => re.test(label.trim()));
  return hit ? { sf: hit[1], icon: hit[2] } : {};
}
