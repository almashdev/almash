import '../../../../../../packages/kit/src/reply-watch/reply-watch.css';
import { call } from '@/lib/db/repo';
import { requireOwner } from '@/lib/server/session';
import { PageHead } from '@/components/ui';
import { ReplyChannelsTable } from '../../../../../../packages/kit/src/reply-watch/ReplyChannelsTable.tsx';
import type { ReplyChannelRow } from '../../../../../../packages/kit/src/reply-watch/model.ts';

export const metadata = { title: 'Reply channels' };
export const dynamic = 'force-dynamic';

// Reply channels (REQ-108, migration 0028; owner only): how each channel the hub watches is answered. Today that is the
// shared line's texts: a text with no reply by text or an answered call in its window opens one To do.
export default async function ReplyChannels() {
  await requireOwner('/reply-channels');
  const rows = await call<ReplyChannelRow[]>('reply_channel_matrix');
  return (
    <>
      <PageHead title="Reply channels" purpose="Each channel's last message in, last reply, who answered this week, and what waited past its window. A text nobody answers opens an urgent To do." />
      <ReplyChannelsTable rows={rows} />
    </>
  );
}
