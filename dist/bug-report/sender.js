'use client';
import { formSender } from "../uploads/browser.js";
export { BUG_REPORT, BUG_SHOT, bugGroup, bugReportFinisher } from "./queue.js";
/** One picture ahead of its report, for the website queue's `senders`. */
export const bugShotSender = (endpoint = '/api/bug-report') => formSender(endpoint, { field: 'shot' });
