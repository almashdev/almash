import 'server-only';
import { cache } from 'react';
import { aiAvailable } from '@kit/ai/index.ts';
import { blogTick, aiAsk, syncSeedTexts, type BlogStore, type Post, type PostStatus } from '@kit/blog/index.ts';
import { NOTES } from '@/features/notes/config';
import { NOTE_SEEDS } from '@/features/notes/seeds';
import { writeNote } from '@/features/notes/write';
import { call } from './db';
import { env } from './env';

// REQ-085: the quiet blog's reads and writes. The database functions are for the server only (migration 0026).
type Row = Record<string, unknown>;
const toPost = (r: Row): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export const notesStore: BlogStore = {
  async list(o) { return (await call<Row[]>('note_list')).map(toPost).filter((p) => !o?.status || p.status === o.status); },
  async get(slug) { const r = await call<Row | null>('note_get', slug); return r ? toPost(r) : null; },
  async save(p) {
    await call('note_save', { slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: [...p.tags], status: p.status,
      links: [...p.links], published_at: p.publishedAt, source: p.source });
  }
};

export const publishedNotes = cache(() => notesStore.list({ status: 'published' }).catch(() => [] as Post[]));
export const publishedNote = cache(async (slug: string) => { const p = /^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? await notesStore.get(slug).catch(() => null) : null; return p?.status === 'published' ? p : null; });

let running = false;
/** The notes job: new seed posts at once, then one model-written post when the cadence allows. The model is slow, so the write runs in the
 *  background and never overlaps itself; the tick returns after the seeds. The write's own result is recorded as job 'notes_write', and
 *  the database allows two tries a day (0036). AI_API_KEY (with CLOUDFLARE_ACCOUNT_ID or AI_API_BASE) names the paid API; LLM_URL the old local model. */
export async function runNotes(): Promise<{ seeded: number; writing: boolean }> {
  const seeded = await syncSeedTexts(notesStore, NOTE_SEEDS);
  if (!aiAvailable(k => env.get(k)) || running) return { seeded, writing: running };
  running = true;
  void writeNote({
    run: (ask) => blogTick({ cfg: NOTES, store: notesStore, seeds: {}, ask }),
    ask: aiAsk(k => env.get(k)),
    claim: () => call<boolean>('notes_write_claim'),
    record: (ok, error, ms) => call('job_ran', 'notes_write', ok, error, ms)
  })
    .catch((e) => console.error('[site] notes write not recorded', (e as Error).name))
    .finally(() => { running = false; });
  return { seeded, writing: true };
}
