import '@kit/learn/learn.css';
import { GuideBook } from '@kit/learn/ui.tsx';
import { requireStaff } from '@/server/session';
import { learn, LEARN } from '@/features/learn/server';

export const metadata = { title: 'Guide' };
export default async function GuidePage({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const staff = await requireStaff(LEARN.guide);
  const { portal } = await searchParams;
  return <GuideBook guides={await learn.guides(staff.session.staff_id)} portal={portal} base={LEARN.guide} />;
}
