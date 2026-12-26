// New emails of one Google mailbox, handed to the website of the business each one was sent to (REQ-112, kit src/mail-in).
// Paste into script.google.com, signed in to that mailbox. In Project Settings, Script Properties, add one property for each
// line of SITES, with the name in `secret` and the value the website has. Then run "setup" once and allow it.
// Every 5 minutes it reads the emails of the last 3 days it has not sent yet. Nothing in Gmail is changed or deleted. The
// websites keep each email once, so an email that is sent twice does no harm.
const SITES = [
  // { address: ['hello@example.com'], url: 'https://example.com/api/inbound/mail', secret: 'SECRET_EXAMPLE' },
];
const QUERY = 'newer_than:3d in:anywhere -in:sent -in:drafts -in:chats -in:spam -in:trash';
const MOST = 2900000; // characters a website takes

function setup() {
  const props = PropertiesService.getScriptProperties();
  SITES.forEach(function (s) { if (!props.getProperty(s.secret)) throw new Error('Add the script property ' + s.secret + ' first.'); });
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sendMail') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendMail').timeBased().everyMinutes(5).create();
  sendMail();
}

function sendMail() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the last run is still busy
  const props = PropertiesService.getScriptProperties(), started = Date.now(), oldest = started - 3 * 864e5;
  // "id:time" of what was sent; one property holds 9 KB, so the list has pages
  const seen = {};
  let late = 0;
  for (let i = 0; i < 20; i++) (props.getProperty('seen' + i) || '').split(' ').forEach(function (x) { const p = x.split(':'); if (p[0] && Number(p[1]) > oldest) seen[p[0]] = Number(p[1]); });
  try {
    for (let at = 0; at < 1000; at += 100) {
      const threads = GmailApp.search(QUERY, at, 100);
      GmailApp.getMessagesForThreads(threads).forEach(function (list) { list.forEach(function (msg) {
        const when = msg.getDate().getTime();
        if (seen[msg.getId()] || when <= oldest || msg.isDraft() || Date.now() - started > 270000) return;
        try { if (send_(msg, props)) seen[msg.getId()] = when; else if (when < started - 36e5) late++; }
        catch (e) { console.warn('An email could not be read: ' + e.message); if (when < started - 36e5) late++; }
      }); });
      if (threads.length < 100 || Date.now() - started > 270000) break;
    }
  } finally {
    const all = Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; }).map(function (id) { return id + ':' + seen[id]; });
    for (let i = 0; i < 20; i++) { const page = all.slice(i * 250, i * 250 + 250).join(' '); if (page) props.setProperty('seen' + i, page); else props.deleteProperty('seen' + i); }
    // still not taken an hour later: say so, once a day, before the email is too old to be sent
    if (late && Number(props.getProperty('told') || 0) < started - 864e5) {
      props.setProperty('told', String(started));
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Emails are not reaching a website', late + ' emails could not be handed over for more than an hour. Open the script\'s Executions page to see which website and why.');
    }
    lock.releaseLock();
  }
}

// true: done with it (taken, or not for any of the websites)
function send_(msg, props) {
  const to = [msg.getTo(), msg.getCc(), msg.getHeader('Delivered-To'), msg.getHeader('X-Forwarded-To'), msg.getHeader('X-Original-To')].join(' ').toLowerCase();
  const words = to.split(/[\s<>,;"()]+/);
  const sites = SITES.filter(function (s) { return s.address.some(function (a) { return words.indexOf(a.toLowerCase()) >= 0; }); });
  if (!sites.length) return true;
  const raw = raw_(msg);
  return sites.map(function (s) {
    const time = String(Date.now()), sign = Utilities.computeHmacSha256Signature(time + '.' + raw, props.getProperty(s.secret), Utilities.Charset.UTF_8);
    const hex = sign.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
    try {
      const res = UrlFetchApp.fetch(s.url, { method: 'post', contentType: 'message/rfc822', payload: Utilities.newBlob(raw, 'message/rfc822').getBytes(), headers: { 'x-mail-time': time, 'x-mail-signature': hex }, muteHttpExceptions: true, followRedirects: false });
      if (res.getResponseCode() === 200) return true;
      console.warn(s.url + ' answered ' + res.getResponseCode());
    } catch (e) { console.warn(s.url + ' did not answer: ' + e.message); }
    return false;
  }).every(Boolean);
}

// An email with large files goes as its headers and words alone.
function raw_(msg) {
  const raw = msg.getRawContent();
  if (raw.length < MOST) return raw;
  const h = function (k, v) { return v ? k + ': ' + String(v).replace(/[\r\n]+/g, ' ') + '\r\n' : ''; };
  return h('From', msg.getFrom()) + h('To', msg.getTo()) + h('Subject', msg.getSubject()) + h('Date', msg.getDate().toUTCString()) + h('Message-ID', msg.getHeader('Message-ID')) +
    'MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n' + msg.getPlainBody().slice(0, 20000) + '\r\n(The files were too large to send.)\r\n';
}
