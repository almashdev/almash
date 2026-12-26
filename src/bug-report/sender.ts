'use client';
import { formSender } from '../uploads/browser.ts';
import type { Sender } from '../uploads/core.ts';
export { BUG_REPORT, BUG_SHOT, bugGroup, bugReportFinisher } from './queue.ts';
/** One picture ahead of its report, for the website queue's `senders`. */
export const bugShotSender = (endpoint = '/api/bug-report'): Sender => formSender(endpoint, { field: 'shot' });
