import { MissingPage } from '@/components/MissingPage';
import { Shell } from '@/components/Shell';

export const metadata = { title: 'Page not found | Almash', robots: { index: false, follow: true } };
export default function NotFound() { return <Shell><MissingPage /></Shell>; }
