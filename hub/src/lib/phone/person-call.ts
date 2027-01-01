// A call to one person (0055, REQ-150; from the reference platform's staff extensions): their portal rings first, then the
// phone on their account, one after the other, because a mobile carrier's voicemail picks up by itself and would end the
// other ring. On the phone they press 1 to take it, so a voicemail never takes the call. Pure, so it is unit tested.
const E164 = /^\+[1-9]\d{6,14}$/;
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const doc = (body: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;
/** How long each of the two rings lasts. */
export const LEG_SECONDS = 20;

/** Rings their phone. It shows our own number, never the caller's. */
export function phoneLegTwiml(o: { phone: string; callerId: string; actionUrl: string; screenUrl: string; ringingUrl: string }): string {
  if (!E164.test(o.phone) || !E164.test(o.callerId)) throw new Error('Not a phone number');
  return doc(`<Dial timeout="${LEG_SECONDS}" answerOnBridge="true" callerId="${xml(o.callerId)}" action="${xml(o.actionUrl)}" method="POST">`
    + `<Number url="${xml(o.screenUrl)}" method="POST" statusCallbackEvent="ringing" statusCallback="${xml(o.ringingUrl)}" statusCallbackMethod="POST">${xml(o.phone)}</Number></Dial>`);
}
/** What they hear when they pick up. Nothing about the caller: a voicemail box may be listening. */
export function screenTwiml(acceptUrl: string): string {
  const say = '<Say voice="alice" language="en-CA">A work call for you. Press 1 to take it.</Say>';
  return doc(`<Gather input="dtmf" numDigits="1" timeout="8" action="${xml(acceptUrl)}" method="POST">${say}<Pause length="2"/>${say}</Gather><Hangup/>`);
}
/** They pressed 1: an empty answer connects the two. */
export const acceptTwiml = (): string => doc('');

/** One ring ended: what comes next. Only a 1 on the phone counts as taken; declined ("busy") goes to the no-answer message.
 *  A call that is over (or one we do not know) gets nothing: a signed request sent again never reads their number. */
export function nextStep(o: { outcome?: string; leg: 'portal' | 'phone'; dialStatus?: string | null; callStatus?: string | null; accepted: boolean; phone: string | null }): 'answered' | 'phone' | 'missed' | 'hung_up' | 'over' {
  if (o.outcome !== 'ringing') return 'over';
  const s = (o.dialStatus ?? '').toLowerCase();
  if (o.leg === 'phone' ? o.accepted : s === 'completed' || s === 'answered') return 'answered';
  if ((o.callStatus ?? '').toLowerCase() === 'completed') return 'hung_up';
  return o.leg === 'portal' && s !== 'busy' && o.phone ? 'phone' : 'missed';
}
