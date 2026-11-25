'use client';
import '../../../packages/kit/src/bug-report/bug-report.css';
import '../../../packages/kit/src/guide-me/guide-me.css';
import { BugReportButton } from '../../../packages/kit/src/bug-report/BugReport.tsx';
import { GuideMe } from '../../../packages/kit/src/guide-me/GuideMe.tsx';
import { FLOWS } from '@/features/guide-me/flows';

// The hub header's help (0016): Guide me (the workflows for every staff member, an Admin's too) and Report a bug (it
// also shows above any open pop-up, and as a tab on the left edge of a phone's screen).
const BASES = [''];
export function HubHelp({ admin }: { admin: boolean }) {
  return (
    <span className="row h-help">
      <GuideMe flows={FLOWS} portal="hub" admin={admin} functions={['staff']} bases={BASES} buttonClass="btn btn--ghost btn--sm" quietClass="btn btn--ghost btn--sm" />
      <BugReportButton portal="hub" mineHref="/bug-reports" buttonClass="btn btn--ghost btn--sm" primaryClass="btn btn--primary btn--sm" />
    </span>
  );
}
