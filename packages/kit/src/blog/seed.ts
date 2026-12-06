// REQ-085: the starting posts are written by hand and kept in the repo (content/blog/*.md), so GitHub holds them. This reads one
// file: a front matter block (title, description, topic, persona, tags, date) then the Markdown body.
import type { Post } from './types.ts';

export function parseSeed(slug: string, file: string): Post {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(file.replace(/\r\n/g, '\n'));
  if (!m) throw new Error(`${slug}: no front matter`);
  const f: Record<string, string> = {};
  for (const line of m[1]!.split('\n')) { const i = line.indexOf(':'); if (i > 0) f[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1'); }
  for (const k of ['title', 'description', 'topic', 'persona', 'tags', 'date']) if (!f[k]) throw new Error(`${slug}: front matter lacks ${k}`);
  const body = m[2]!.trim();
  const links = [...new Set([...body.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((x) => x[1]!))];
  return { slug, title: f.title!, description: f.description!, bodyMd: body, topicId: f.topic!, personaId: f.persona!, tags: f.tags!.split(',').map((x) => x.trim()),
    status: 'published', links, publishedAt: new Date(f.date!).toISOString(), updatedAt: new Date(f.date!).toISOString(), source: 'seed' };
}
