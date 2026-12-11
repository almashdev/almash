import { Linking } from 'react-native';
import { query } from '../api-core';
import type { createClient } from '../api-core';
import type { ActResult, Handoff } from '../view';
import { HANDOFF_PROBLEM, keptFor, readHandoff, type HandoffProblemKey } from '../handoff-logic';

// A hand-off through the phone's own browser (Linking, never a WebView), for an outside consent screen. The same safe
// pattern as a staff sign-in: what the server asked the app to keep (a secret verifier and the flow) stays in the Keychain
// or Keystore, never in a URL; the universal link brings back the code and the state, and the app then sends the finish
// act with the code and what it kept. expo-secure-store is an optional peer: without it a hand-off says it cannot start.
const store = () => { try { return require('expo-secure-store') as typeof import('expo-secure-store'); } catch { return null; } };

export type HandoffDone = { ok: boolean; text: string; path?: string };
export type HandoffConfig = {
  views: ReturnType<typeof createClient>;
  /** The secure-store key, for example 'brand.handoff'. */
  storeKey: string;
  /** Matches the callback universal link and captures its query string, for example /^https:\/\/brand\.example\/app\/connect-callback\?([^#]*)/. */
  callback: RegExp;
  /** Brand words for any problem. */
  problems?: Partial<Record<HandoffProblemKey, string>>;
};

/** Wire a hand-off once at start up (it listens for the callback link for the app's whole life). */
export function createHandoff(cfg: HandoffConfig) {
  const words: Record<string, string> = { ...HANDOFF_PROBLEM, ...cfg.problems };
  const KEY = cfg.storeKey;
  const opts = (s: NonNullable<ReturnType<typeof store>>) => ({ keychainAccessible: s.WHEN_UNLOCKED_THIS_DEVICE_ONLY });

  async function startHandoff(h: Handoff): Promise<{ ok: boolean; message?: string }> {
    const s = store();
    if (!s || !/^https:\/\//.test(h.url)) return { ok: false, message: words.setup };
    await s.setItemAsync(KEY, JSON.stringify({ state: h.state, keep: h.keep, path: h.path, finish: h.finish, at: Date.now() }), opts(s));
    return Linking.openURL(h.url).then(() => ({ ok: true }), () => ({ ok: false, message: 'The browser did not open. Try again.' }));
  }
  async function finish(url: string): Promise<HandoffDone> {
    const s = store();
    if (!s) return { ok: false, text: words.setup! };
    const back = readHandoff(url, cfg.callback)!;
    if ('problem' in back) { await s.deleteItemAsync(KEY, opts(s)); return { ok: false, text: words[back.problem]! }; }
    const k = keptFor(await s.getItemAsync(KEY, opts(s)), back);
    await s.deleteItemAsync(KEY, opts(s));
    if (!k.ok) return { ok: false, text: words[k.problem]! };
    const r = await cfg.views.post<ActResult>(`/v${k.kept.path}${query({ act: k.kept.finish })}`, { ...k.kept.keep, code: back.code });
    return r.ok ? { ok: true, text: r.data.message ?? 'Saved.', path: k.kept.path } : { ok: false, text: r.error, path: k.kept.path };
  }
  // one answer per link: a cold start replays it, and the screen it opens may ask again
  let last: { url: string; done: Promise<HandoffDone> } | null = null;
  /** Finish the hand-off a link brings back (once per link), or null when the link is something else. */
  function handleHandoff(url: string | null | undefined): Promise<HandoffDone> | null {
    if (!url || !readHandoff(url, cfg.callback)) return null;
    if (last?.url !== url) last = { url, done: finish(url) };
    return last.done;
  }
  /** The hand-off that came back while the app was open, if any. */
  const lastHandoff = (): Promise<HandoffDone> | null => last?.done ?? null;
  // listen for the app's whole life: the link can come back while any screen is open
  Linking.addEventListener('url', (e) => { handleHandoff(e.url); });
  return { startHandoff, handleHandoff, lastHandoff };
}
