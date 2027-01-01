// One live send through Amazon SES v2 (REQ-093): from the brand's own domain to one address, using the keys in the environment
// (the server's ses.env). Prints the SES message id or the refusal; never prints a key. Usage: node ses-test.mjs <from> <to> [subject] [words]
import { createHmac, createHash } from 'node:crypto';
const [from, to, subject = 'Mail test from the Almash server', words = `This is a one-off delivery test sent through Amazon SES from ${from}. Nothing to do.`] = process.argv.slice(2);
const { AWS_SES_ACCESS_KEY_ID: ak, AWS_SES_SECRET_ACCESS_KEY: sk, AWS_SES_REGION: region = 'ca-central-1', AWS_SES_CONFIGURATION_SET: cset } = process.env;
if (!from || !to || !ak || !sk) { console.log('need <from> <to> and the AWS_SES_* keys in the environment'); process.exit(1); }
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();
const sha = (d) => createHash('sha256').update(d).digest('hex');
const host = `email.${region}.amazonaws.com`, path = '/v2/email/outbound-emails';
const body = JSON.stringify({
  FromEmailAddress: from, Destination: { ToAddresses: [to] }, ...(cset ? { ConfigurationSetName: cset } : {}),
  Content: { Simple: { Subject: { Data: subject }, Body: { Text: { Data: words } } } },
});
const now = new Date(), amz = now.toISOString().replace(/[:-]|\.\d{3}/g, ''), day = amz.slice(0, 8);
const canon = `POST\n${path}\n\ncontent-type:application/json\nhost:${host}\nx-amz-date:${amz}\n\ncontent-type;host;x-amz-date\n${sha(body)}`;
const scope = `${day}/${region}/ses/aws4_request`;
const sts = `AWS4-HMAC-SHA256\n${amz}\n${scope}\n${sha(canon)}`;
const key = hmac(hmac(hmac(hmac(`AWS4${sk}`, day), region), 'ses'), 'aws4_request');
const sig = createHmac('sha256', key).update(sts).digest('hex');
const res = await fetch(`https://${host}${path}`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-amz-date': amz, authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${sig}` } });
console.log('status', res.status, (await res.text()).slice(0, 300));
