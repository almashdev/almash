'use client';
import { useState, type ReactNode } from 'react';
import { detailCount, hasBlocking, type DataIssue } from './index.ts';

// The data check pop-up (REQ-029): names exactly what looks wrong on a record and how to fix it, on the record's page
// and in the person's own portal. A blocking issue cannot be closed; a warning can be closed for now. `answers` holds the
// business's own controls for each warning by its key (Remind me later, It is correct with the reason: forms posting to
// server actions that call app.data_check_answer_do; a map of elements, so a server component can pass it), `children`
// any links under the list. Styles: import '@almash/kit/data-checks/data-checks.css'
// once in the frame; set --akdc-* (or the brand's --brand, --line tokens) to match the brand.
export function DataCheckPopup({ issues, who, answers, children }: { issues: readonly DataIssue[]; who: string; answers?: Readonly<Record<string, ReactNode>>; children?: ReactNode }) {
  const blocking = hasBlocking(issues);
  const [open, setOpen] = useState(true);
  if (!issues.length) return null;
  if (!open) return <p className="akdc-reopen"><button type="button" className="akdc-btn" onClick={() => setOpen(true)}>{detailCount(issues.length)} to check on {who}</button></p>;
  return (
    <div role="alertdialog" aria-modal="false" aria-labelledby="akdc-title" data-testid="data-check" className={blocking ? 'akdc akdc--blocking' : 'akdc'}>
      <h2 id="akdc-title" className="akdc-title">{blocking ? 'Fix before going on' : 'Please check'}: {who}</h2>
      <ul className="akdc-list">{issues.map((i) => (
        <li key={i.key} data-check={i.key}>
          <p className="akdc-msg">{i.severity === 'blocking' ? 'Must fix: ' : ''}{i.message}</p>
          {i.fix ? <p className="akdc-fix">{i.fix}</p> : null}
          {answers?.[i.key] && i.severity !== 'blocking' ? <div className="akdc-answer">{answers[i.key]}</div> : null}
        </li>))}</ul>
      {children ? <div className="akdc-more">{children}</div> : null}
      {!blocking ? <button type="button" className="akdc-btn" onClick={() => setOpen(false)}>Close for now</button> : null}
    </div>
  );
}
