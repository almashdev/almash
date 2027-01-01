import { MissingPage } from '@/components/MissingPage';

// the layout of these pages already draws the menu and the footer
export const metadata = { title: 'Page not found | Almash', robots: { index: false, follow: true } };
export default function NotFound() { return <MissingPage />; }
