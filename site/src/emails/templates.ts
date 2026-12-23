import { defineTemplates } from '../../../packages/kit/src/email/ses.ts';
import type { EmailDef } from './theme.ts';

// The email catalogue of the Almash site. Names follow the CarmaCars catalogue with the site's nouns:
// renter_request_received > enquirer_request_received, staff_booking_request_new > staff_enquiry_new.
// Every value a person typed is escaped by the theme. No pay figures, no other brand's name as the sender.
const first = (name: string | null | undefined) => (name ?? '').trim().split(/\s+/)[0] || 'there';
const TOPIC: Record<string, string> = { general: 'General question', partnership: 'Partnership', press: 'Press', careers: 'Careers', investor: 'Investing', brand: 'One of our companies', relay: 'Brand site form' };
export const topicLabel = (t: string) => TOPIC[t] ?? 'General question';

export interface EnquiryVars { name: string | null; topic: string; brandName: string | null; message: string | null; company: string | null; hasEmail: boolean; hasPhone: boolean; staffUrl: string }

export const TEMPLATES = {
  enquirer_request_received: (v: EnquiryVars): EmailDef => ({
    subject: 'We got your message',
    preheader: 'Thanks for writing to Almash. A person will reply soon.',
    blocks: [
      { p: `Hi ${first(v.name)},` },
      { p: 'Thanks for writing to Almash. Your message is with our team and a person will reply, usually within one business day.' },
      { facts: [['Topic', topicLabel(v.topic)], ['About', v.brandName], ['Company', v.company]] },
      ...(v.message ? [{ h: 'Your message' }, { quote: v.message.slice(0, 1500) }] : []),
      { small: 'If anything changes, reply to this email and it reaches the same team.' }
    ]
  }),
  staff_enquiry_new: (v: EnquiryVars): EmailDef => ({
    subject: `New enquiry: ${topicLabel(v.topic)}`,
    preheader: 'A new enquiry is waiting for a reply.',
    blocks: [
      { p: `A new enquiry came in from ${first(v.name) === 'there' ? 'a visitor' : first(v.name)}.` },
      { facts: [['Topic', topicLabel(v.topic)], ['About', v.brandName], ['Company', v.company], ['Can reply by', [v.hasEmail ? 'email' : '', v.hasPhone ? 'phone' : ''].filter(Boolean).join(' and ')]] },
      { button: { label: 'Open the enquiry', href: v.staffUrl } },
      { small: 'Contact details stay in the portal. Changing the status closes the reply to-do.' }
    ]
  }),
  staff_site_alert: (v: { title: string; detail: string | null; url: string }): EmailDef => ({
    subject: `Site alert: ${v.title}`,
    preheader: 'Something on almash.ca needs a look.',
    blocks: [{ p: `**${v.title}**` }, ...(v.detail ? [{ p: v.detail }] : []), { button: { label: 'Open the portal', href: v.url } }]
  }),
  staff_site_recovered: (v: { title: string; url: string }): EmailDef => ({
    subject: `Recovered: ${v.title}`,
    preheader: 'The alert has cleared.',
    blocks: [{ p: `This alert has cleared: **${v.title}**.` }, { small: 'Nothing more to do.' }, { button: { label: 'Open the portal', href: v.url } }]
  }),
  staff_job_failed: (v: { job: string; error: string; url: string }): EmailDef => ({
    subject: `A scheduled job failed: ${v.job}`,
    preheader: 'A background job on almash.ca did not finish.',
    blocks: [{ p: `The job **${v.job}** failed three times in a row.` }, { facts: [['Job', v.job], ['Last error', v.error.slice(0, 300)]] }, { button: { label: 'Open the portal', href: v.url } }]
  }),
  enquirer_chat_reply: (v: { name: string | null; message: string; url: string }): EmailDef => ({
    subject: 'A reply to your chat with Almash',
    preheader: 'We answered the message you left in the chat.',
    blocks: [
      { p: `Hi ${first(v.name)},` },
      { p: 'You left the chat before we could answer. Here is our reply:' },
      { p: v.message },
      { button: { label: 'Open the chat', href: v.url } },
      { small: 'Reply to this email, or open almash.ca in the same browser to keep talking in the chat.' }
    ]
  }),
  applicant_application_received: (v: { name: string | null; role: string; roleUrl: string }): EmailDef => ({
    subject: `Your application: ${v.role}`,
    preheader: 'We have your application. Here is what happens next.',
    blocks: [
      { p: `Hi ${first(v.name)},` },
      { p: `Thanks for applying for **${v.role}** at Almash. We have your application.` },
      { h: 'What happens next' },
      { p: '1. We read your application.\n2. A short video interview you can record at any time.\n3. A short conversation with a person.\n4. An offer.' },
      { button: { label: 'See the role', href: v.roleUrl } },
      { small: 'There are no tests of any kind. If we need anything else we will write to this address.' }
    ]
  })
} as const;
export type TemplateName = keyof typeof TEMPLATES;

// Every template names its category, and the category picks the provider (kit 0.1.2): these all go through Amazon SES.
// The site sends no marketing email in R1; a marketing template added later must say so here and goes through SES.
export const CATALOGUE = defineTemplates<TemplateName>({
  enquirer_request_received: { category: 'transactional', subject: 'We got your message', description: 'To the person who sent the contact form, at once.' },
  staff_enquiry_new: { category: 'staff', subject: 'New enquiry', description: 'To Admins and the extra addresses in Settings, at once.' },
  staff_site_alert: { category: 'staff', subject: 'Site alert', description: 'To Admins when a watchdog raises an alert.' },
  staff_site_recovered: { category: 'staff', subject: 'Recovered', description: 'To Admins when the alert clears.' },
  staff_job_failed: { category: 'staff', subject: 'A scheduled job failed', description: 'To Admins after three failures in a row.' },
  enquirer_chat_reply: { category: 'transactional', subject: 'A reply to your chat', description: 'To a visitor who left the chat page, when staff answer.' },
  applicant_application_received: { category: 'transactional', subject: 'Your application', description: 'To an applicant, at once.' }
});

