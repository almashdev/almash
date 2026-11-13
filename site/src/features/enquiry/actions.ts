'use server';
import { headers } from 'next/headers';
import { cleanLead } from '@kit/track/leads.ts';
import { verifyTurnstile } from '@kit/security/turnstile.ts';
import { TEMPLATES, type EnquiryVars } from '@/emails/templates';
import { call, dbMessage } from '@/server/db';
import { asQueued, render } from '@/server/email';
import { env } from '@/server/env';
import { addressOf, visitorKey } from '@/server/request';
import { brands } from '@/server/settings';

export interface FormState { ok: boolean; problems: string[]; values: Record<string, string> }
const TOPICS = ['general', 'partnership', 'press', 'careers', 'investor', 'brand'];
import { CONSENT_TEXT } from './consent';

/** The bot check: Turnstile when its secret is set. Without a secret the form passes only outside production. */
async function human(form: FormData, h: Headers): Promise<boolean> {
  if (String(form.get('website') ?? '') !== '') return false; // the hidden field only a script fills in
  return verifyTurnstile({ secret: env.turnstileSecret(), token: String(form.get('cf-turnstile-response') ?? '') || null, ip: addressOf(h), allowMissingSecret: process.env.NODE_ENV !== 'production' || process.env.TURNSTILE_OPTIONAL === '1' });
}

// The public enquiry form. The database validates, rate limits, de-duplicates, records consent for Almash only and
// queues both emails in one transaction; this action cleans the input and renders the emails in the Almash theme.
export async function sendEnquiry(_prev: FormState, form: FormData): Promise<FormState> {
  const v = (k: string) => String(form.get(k) ?? '').trim();
  const values = { name: v('name'), email: v('email'), phone: v('phone'), company: v('company'), topic: v('topic'), about: v('about'), message: v('message') };
  const fail = (...problems: string[]): FormState => ({ ok: false, problems, values });
  const h = await headers();
  if (!(await human(form, h))) return fail('The bot check did not pass. Reload the page and try again.');
  const problems: string[] = [];
  if (!values.name) problems.push('Name: add your name.');
  if (!values.message) problems.push('Message: tell us what this is about.');
  if (values.message.length > 2000) problems.push('Message: keep it under 2,000 characters.');
  const cleaned = cleanLead({ name: values.name, email: values.email, phone: values.phone, message: values.message, form: 'contact', consent_marketing: form.get('consent') === 'on' });
  if (!cleaned.ok) problems.push(cleaned.message);
  if (problems.length || !cleaned.ok) return fail(...problems);
  const lead = cleaned.lead;
  const list = await brands();
  const brand = list.find((b) => b.id === values.about) ?? null;
  const topic = TOPICS.includes(values.topic) ? values.topic : brand ? 'brand' : 'general';
  const vars: EnquiryVars = { name: lead.name, topic, brandName: brand?.name ?? null, message: lead.message, company: values.company || null, hasEmail: !!lead.email, hasPhone: !!lead.phone, staffUrl: `${env.origin()}/staff/enquiries` };
  const [toEnquirer, toStaff] = await Promise.all([render(TEMPLATES.enquirer_request_received(vars), 'transactional'), render(TEMPLATES.staff_enquiry_new(vars), 'staff')]);
  try {
    await call('enquiry_submit', { name: lead.name, email: lead.email, phone: lead.phone, message: lead.message, company: values.company, topic, brand: brand?.id ?? 'almash', form: 'contact',
      source: 'website', path: '/contact', visitor: await visitorKey(h), address_key: await visitorKey(h), consent_marketing: lead.consent_marketing, consent_text: lead.consent_marketing ? CONSENT_TEXT : null,
      emails: [asQueued(toEnquirer, 'enquirer_request_received', 'enquirer'), asQueued(toStaff, 'staff_enquiry_new', 'staff')] });
  } catch (e) { return fail(dbMessage(e)); }
  return { ok: true, problems: [], values: {} };
}
