// REQ-085: reads content/blog/*.md and makes sure each one is in the store (new files are added, an edited file replaces its row).
// A post an Admin unpublished stays unpublished: its status is kept. Node only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BlogStore } from './types.ts';
import { parseSeed } from './seed.ts';

export async function syncSeeds(store: BlogStore, dir: string): Promise<number> {
  let n = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md')).sort()) {
    const post = parseSeed(f.replace(/\.md$/, ''), readFileSync(join(dir, f), 'utf8'));
    const have = await store.get(post.slug);
    if (have && have.source === 'seed' && have.bodyMd === post.bodyMd && have.title === post.title) continue;
    await store.save(have ? { ...post, status: have.status } : post);
    n++;
  }
  return n;
}
