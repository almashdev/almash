'use client';
import '@kit/bug-report/bug-report.css';
import '@kit/guide-me/guide-me.css';
import { BugReportButton } from '@kit/bug-report/BugReport.tsx';
import { GuideMe } from '@kit/guide-me/GuideMe.tsx';
import { FLOWS } from './flows';

// The staff header's help (0019): Guide me and Report a bug (also above any open pop-up, and a left-edge tab on a phone).
const BASES = [''];
export function StaffHelp({ admin }: { admin: boolean }) {
  return (
    <span className="portal-help">
      <GuideMe flows={FLOWS} portal="staff" admin={admin} functions={['staff']} bases={BASES} buttonClass="btn-s btn-s--quiet" quietClass="btn-s btn-s--quiet" />
      <BugReportButton portal="staff" mineHref="/staff/bug-reports" buttonClass="btn-s btn-s--quiet" primaryClass="btn-s" />
    </span>
  );
}
