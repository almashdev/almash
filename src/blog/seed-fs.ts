// REQ-085: reads content/blog/*.md into the store (Node only; a build that does not ship the folder passes the texts to syncSeedTexts).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BlogStore } from './types.ts';
import { syncSeedTexts } from './seed.ts';

export function seedFiles(dir: string): Record<string, string> {
  return Object.fromEntries(readdirSync(dir).filter((x) => x.endsWith('.md')).map((f) => [f.replace(/\.md$/, ''), readFileSync(join(dir, f), 'utf8')]));
}
export const syncSeeds = (store: BlogStore, dir: string): Promise<number> => syncSeedTexts(store, seedFiles(dir));
