// Guide me in the site's staff portal (0019): one step file a workflow (flows/*.json). The steps name data-guide="..."
// elements on the live screens; flows.test.ts checks every name is there. docs/guide-me-coverage.md lists the coverage.
import type { Flow } from '@kit/guide-me/engine.ts';
import answerEnquiry from './flows/site-answer-enquiry.json';
import reportBug from './flows/site-report-bug.json';

export const FLOWS: Flow[] = [answerEnquiry, reportBug] as Flow[];
