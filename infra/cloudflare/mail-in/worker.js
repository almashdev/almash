// Customer emails reach the website (REQ-142): Cloudflare Email Routing hands each email to a brand's desks to this worker. It goes to the team
// mailbox first, as before, and then to the site's own door (@almash/kit/mail-in takeMail), which answers it: code, the site's AI, an agent, a
// person. A copy that did not reach the site is still in the mailbox. One worker per brand, made by .github/workflows/email-routing.yml.
// SITE_URL: the full address of the door. FORWARD_TO: the verified mailbox. MAIL_IN_SECRET: the same value as on the site.
const MAX = 1_000_000; // characters: the words come before the attachments, and those stay in the mailbox
const WAITS = [5, 20, 60, 120, 240]; // seconds, while a site restarts

/** The start of the raw email, after the address it was sent to. No check of the sender is passed on: nobody can write one in for us. */
export async function rawOf(message) {
  const reader = message.raw.pipeThrough(new TextDecoderStream()).getReader();
  let raw = '';
  while (raw.length < MAX) { const { done, value } = await reader.read(); if (done) break; raw += value; }
  reader.cancel().catch(() => undefined);
  return `Delivered-To: ${message.to}\r\nAuthentication-Results: mail-in; none\r\n${raw.slice(0, MAX)}`;
}

export async function sign(secret, time, raw) {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(`${time}.${raw}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async email(message, env, ctx, wait = (s) => new Promise((r) => setTimeout(r, s * 1000))) {
    const raw = await rawOf(message);
    // a mailbox that refuses must not keep the site from answering
    const kept = await message.forward(env.FORWARD_TO).then(() => true, (e) => { console.log(`not forwarded: ${e instanceof Error ? e.name : 'error'}`); return false; });
    for (let i = 0; ; i++) {
      const time = String(Date.now());
      const status = await fetch(env.SITE_URL, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'message/rfc822', 'x-mail-time': time, 'x-mail-signature': await sign(env.MAIL_IN_SECRET, time, raw) }, body: raw })
        .then((r) => r.status, () => 0);
      if (status === 200) return;
      if (i >= WAITS.length) {
        console.log(`the site did not take it: ${status}`);
        // nobody has it: the sender must know
        if (!kept) message.setReject('We could not take this email. Please send it again.');
        return;
      }
      await wait(WAITS[i]);
    }
  },
};
