'use server';
import { headers } from 'next/headers';
import { cleanLead } from '@kit/track/leads.ts';
import { verifyTurnstile } from '@kit/security/turnstile.ts';
import { TEMPLATES } from '@/emails/templates';
import { careers } from '@/server/careers';
import { call, dbMessage } from '@/server/db';
import { render } from '@/server/email';
import { env } from '@/server/env';
import { hubPost } from '@/server/hub';
import { addressOf, visitorKey } from '@/server/request';
import { countryByCode } from './countries';

export interface ApplyState { ok: boolean; problems: string[]; values: Record<string, string> }

// One application flow for every Almash business: the form posts here, this site signs it to the hub, and the hub's
// hiring pipeline holds the candidate tagged with the role's business. No applicant table lives on this site.
export async function sendApplication(_prev: ApplyState, form: FormData): Promise<ApplyState> {
  const v = (k: string) => String(form.get(k) ?? '').trim();
  const values = { role: v('role'), name: v('name'), email: v('email'), phone: v('phone'), country: v('country'), about: v('about'), experience: v('experience') };
  const fail = (...problems: string[]): ApplyState => ({ ok: false, problems, values });
  const h = await headers();
  if (String(form.get('website') ?? '') !== '') return fail('The bot check did not pass. Reload the page and try again.');
  if (!(await verifyTurnstile({ secret: env.turnstileSecret(), token: v('cf-turnstile-response') || null, ip: addressOf(h), allowMissingSecret: process.env.NODE_ENV !== 'production' || process.env.TURNSTILE_OPTIONAL === '1' }))) {
    return fail('The bot check did not pass. Reload the page and try again.');
  }
  const { roles } = await careers();
  const role = roles.find((r) => r.slug === values.role);
  if (!role) return fail('This role is no longer open. See the other open roles on the careers page.');
  const problems: string[] = [];
  if (!values.name) problems.push('Name: add your full name.');
  if (!values.email) problems.push('Email: add an email address so we can reply.');
  const country = countryByCode(values.country);
  if (!country) problems.push('Country: choose where you live.');
  else if (role.applicant_countries.length && !role.applicant_countries.includes(country.code)) problems.push(`Country: this role is not open to applicants in ${country.name} right now.`);
  if (values.experience.length < 20) problems.push('Experience: tell us about your experience in a few sentences.');
  if (values.experience.length > 2000 || values.about.length > 2000) problems.push('Keep each answer under 2,000 characters.');
  const cleaned = cleanLead({ name: values.name, email: values.email, phone: values.phone, form: 'careers' });
  if (!cleaned.ok) problems.push(cleaned.message);
  if (problems.length || !cleaned.ok) return fail(...problems);
  if (!(await call<boolean>('rate_check', `apply:${await visitorKey(h)}`, 5, '1 hour').catch(() => false))) return fail('That is a lot of applications in a short time. Try again in an hour.');
  const r = await hubPost<{ id: string; duplicate: boolean }>('/internal/v1/careers/apply', { role: role.slug, name: cleaned.lead.name, email: cleaned.lead.email, phone: cleaned.lead.phone, country: country!.code,
    answers: { experience: values.experience, about: values.about }, source: 'almash.ca' }, { timeoutMs: 5000 });
  if (!r.ok) return fail(r.status === 422 || r.status === 409 || r.status === 429 ? r.message : 'We could not save your application just now. Nothing was lost on this page: try again in a minute.');
  if (!r.data.duplicate && cleaned.lead.email) {
    try {
      const mail = await render(TEMPLATES.applicant_application_received({ name: cleaned.lead.name, role: role.title, roleUrl: `${env.origin()}/careers/${role.slug}` }));
      await call('outbox_queue', { to: cleaned.lead.email, subject: mail.subject, html: mail.html, text: mail.text, template: 'applicant_application_received', category: 'transactional' });
    } catch (e) { console.error('[site] application email not queued:', dbMessage(e)); }
  }
  return { ok: true, problems: [], values: {} };
}
