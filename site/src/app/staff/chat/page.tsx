import '@kit/chat/chat.css';
import { ChatInbox } from '@kit/chat/Inbox.tsx';
import { requireStaff } from '@/server/session';

export const metadata = { title: 'Live chat', robots: { index: false, follow: false } };

// Live chat (0023): visitors waiting for a person come first. Staff reply, take, hand back, add a staff-only note and close.
export default async function Chat() {
  await requireStaff('/staff/chat');
  return (
    <section className="portal-stack">
      <h1 className="h-2">Live chat</h1>
      <p className="note">Visitors from almash.ca. The assistant answers first and hands over when a person is needed.</p>
      <ChatInbox endpoint="/api/staff/chat" />
    </section>
  );
}
