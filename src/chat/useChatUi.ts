import { useCallback, useEffect, useRef, useState } from 'react';
import { setTaste, tasteOf, choicesNow, type ChatUi, type Tastes } from './cards.ts';

// The cards and choices of a chat, for the website's widget and the phone app: what was liked and turned down (read once; a tap shows
// at once and is then kept), the buttons under the newest answer, and the greeting of an empty chat.
export type { ChatUi } from './cards.ts';
type Shown = { id: number; sender: string; ui?: ChatUi | null };
type Answer = { ok: boolean; choices?: string[]; greeting?: string | null; liked?: string[]; passed?: string[] };

export function useChatUi({ post, token, msgs, status, open, page, onError }: {
  /** One request to the chat's address. It may answer null or throw when there is no signal. */ post: (body: Record<string, unknown>) => Promise<Answer | null>;
  token: string | null; msgs: readonly Shown[]; status: string; /** the visitor sees the chat */ open: boolean; page: () => string; onError: (words: string) => void }) {
  const [hello, setHello] = useState<{ greeting: string; choices: string[] } | null>(null);   // an empty chat of a business that has choices
  const [tastes, setTastes] = useState<Tastes | null>(null);   // null: this site keeps no likes
  const touched = useRef(false), now = useRef({ post, page, onError });
  now.current = { post, page, onError };
  const anyCards = msgs.some((m) => m.ui?.cards?.length);
  useEffect(() => { if (open && !token && !hello) now.current.post({ action: 'hello', page: now.current.page() }).then((p) => { if (p?.ok && p.choices?.length) setHello({ greeting: p.greeting ?? '', choices: p.choices }); }).catch(() => undefined); }, [open, token, hello]);
  useEffect(() => { if (!token) { touched.current = false; setTastes(null); } }, [token]);   // a new conversation starts with nothing liked
  useEffect(() => { if (token && anyCards) now.current.post({ action: 'taste', token }).then((p) => { if (p?.ok && !touched.current) setTastes({ liked: p.liked ?? [], passed: p.passed ?? [] }); }).catch(() => undefined); }, [token, anyCards]);
  const taste = useCallback(async (id: string, liked: boolean | null) => {
    const was = tasteOf(tastes, id);
    touched.current = true; now.current.onError(''); setTastes((t) => setTaste(t, id, liked));
    const p = await now.current.post({ action: 'taste', token, item: id, liked }).catch(() => null);
    if (!p?.ok) { setTastes((t) => setTaste(t, id, was)); now.current.onError('That was not saved. Please try again.'); }
  }, [tastes, token]);
  return { hello, tastes, taste, choices: choicesNow(msgs, status, token ? null : hello?.choices) };
}
