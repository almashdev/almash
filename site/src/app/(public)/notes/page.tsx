import '@kit/blog/blog.css';
import { BlogIndex } from '@kit/blog/Pages.tsx';
import { JsonLd } from '@/components/JsonLd';
import { NOTES } from '@/features/notes/config';
import { meta } from '@/lib/meta';
import { publishedNotes } from '@/server/notes';

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Notes from Almash on how its companies began', path: NOTES.basePath,
  description: 'How Almash works, written by the people who run it: the steps, the rules and the small details behind each company.' });
export default async function Notes() {
  return (
    <>
      <JsonLd path={NOTES.basePath} trail={[['Home', '/'], ['Notes']]} />
      <BlogIndex cfg={NOTES} posts={await publishedNotes()} />
    </>
  );
}
