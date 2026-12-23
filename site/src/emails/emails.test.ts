import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE, TEMPLATES, type EnquiryVars } from './templates.ts';
import { BRAND, renderEmail, type EmailDef } from './theme.ts';

// The email preview test (owner rule: every email in this business's own brand). Every template renders in the Almash
// theme, names no other brand as the sender, has a plain-text twin and escapes what a person typed.
const footer = { origin: 'https://almash.example.test', legalEntity: 'Almash Test Inc.', mailingAddress: '1 Example St, Toronto', location: 'Toronto, Canada', reason: 'You are getting this email because you wrote to Almash.' };
const v: EnquiryVars = { name: 'Rita <b>Example</b>', topic: 'partnership', brandName: 'Zillions', message: 'Hello <script>alert(1)</script>', company: 'Example Co', hasEmail: true, hasPhone: false, staffUrl: 'https://almash.example.test/staff/enquiries' };
const samples: Record<keyof typeof TEMPLATES, EmailDef> = {
  enquirer_request_received: TEMPLATES.enquirer_request_received(v), staff_enquiry_new: TEMPLATES.staff_enquiry_new(v),
  staff_site_alert: TEMPLATES.staff_site_alert({ title: 'Emails are waiting to send', detail: 'Check the keys.', url: 'https://almash.example.test/staff/outbox' }),
  staff_site_recovered: TEMPLATES.staff_site_recovered({ title: 'Emails are waiting to send', url: 'https://almash.example.test/staff' }),
  staff_job_failed: TEMPLATES.staff_job_failed({ job: 'careers', error: 'unreachable', url: 'https://almash.example.test/staff/health' }),
  enquirer_chat_reply: TEMPLATES.enquirer_chat_reply({ name: 'Ann', message: 'Yes, call us <b>Example</b> on Monday.', url: 'https://almash.example.test' }),
  applicant_application_received: TEMPLATES.applicant_application_received({ name: 'Ann', role: 'Field Crew', roleUrl: 'https://almash.example.test/careers/field-crew' })
};
const OTHER_BRANDS = /CarmaCars|carmacars/;
const LONG_DASH = new RegExp(`[${String.fromCharCode(0x2014, 0x2013)}]`);

for (const [name, def] of Object.entries(samples)) {
  test(`${name} renders in the Almash theme with a plain-text twin`, () => {
    const r = renderEmail(def, footer);
    assert.ok(r.html.includes(`color:${BRAND.red}`) && r.html.includes('>Almash</a>'), 'the wordmark header is missing');
    assert.ok(r.html.includes('Almash Test Inc., 1 Example St, Toronto'), 'the legal line is missing');
    assert.ok(r.text.includes('Almash Test Inc.') && r.text.length > 40);
    assert.ok(!OTHER_BRANDS.test(r.html + r.text + r.subject), 'another brand is named');
    assert.ok(!LONG_DASH.test(r.html + r.text + r.subject), 'a long dash');
    assert.ok(!/<script|<b>Example/.test(r.html), 'typed text was not escaped');
    assert.ok(r.subject.length > 5 && r.subject.length <= 78);
  });
}
test('every template declares a category, and none of them is marketing', () => {
  assert.deepEqual(Object.keys(CATALOGUE).sort(), Object.keys(TEMPLATES).sort());
  for (const t of Object.values(CATALOGUE)) assert.equal(t.provider, 'ses');
});
test('a marketing email carries the unsubscribe link in the footer; a link that is not https is dropped', () => {
  const r = renderEmail({ subject: 'News from Almash', preheader: 'x', blocks: [{ p: 'Hello' }, { button: { label: 'Open', href: 'javascript:alert(1)' } }] }, { ...footer, unsubscribeUrl: 'https://almash.example.test/unsubscribe?t=a.b' });
  assert.ok(r.html.includes('Unsubscribe</a>') && r.text.includes('Unsubscribe: https://almash.example.test/unsubscribe?t=a.b'));
  assert.ok(!r.html.includes('javascript:'));
});
