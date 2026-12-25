import '@kit/learn/learn.css';
import type { DeckUpdate } from '@kit/learn/index.ts';
import { DeckView } from '@kit/learn/ui.tsx';
import { investorFeed } from '@kit/investor/feed.ts';
import { requireLearnAdmin } from '@/features/learn/server';
import { LEARN } from '@/features/learn/server';
import { deck } from '@/content/deck';
import updates from '@/content/deck-updates.json';

// The investor deck (Owner and Admin): slides from src/content/deck.ts, updates generated from docs/releases, without the
// lines that name tools or build work (kit investorFeed); a release older than the newest four shows its summary only.
const all = updates as DeckUpdate[];
const shown = investorFeed(all).flatMap((f, i) => { const u = all.find((x) => x.id === f.id); return u ? [{ ...u, title: f.title, points: i < 4 ? f.points : [] }] : []; });
export const metadata = { title: 'Investor deck', robots: { index: false, follow: false } };
export default async function DeckPage() {
  await requireLearnAdmin(LEARN.deck);
  return <DeckView deck={deck} updates={shown} />;
}
