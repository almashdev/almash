// A question an agent asks a person, in the phone app (REQ-161): what holds it back. The rules of what shows are ../ask/model.ts, the same as the website's.
// With the app closed no phone lets an app fill the screen: there the alert shows, and the question opens when the app is opened.
import type { AskBusy } from '../ask/model.ts';
let call = false, customer = false, pay = false, holds = 0, saves = 0, errorUntil = 0;
/** A call rings or runs: the phone part of the app says so. */
export const setAskCall = (on: boolean): void => { call = on; };
/** A customer holds the device: nothing of the team shows. */
export const setAskQuiet = (on: boolean): void => { customer = on; };
/** A payment is open (the card form, the wallet's own window): nothing shows until it is done. */
export const setAskPay = (on: boolean): void => { pay = on; };
/** A save runs: a busy Button of ui.tsx says so. Answers how to let go. */
export function askSaving(): () => void { saves++; let on = true; return () => { if (on) { on = false; saves--; } }; }
/** A message that something failed just came up: it is read first, as long as the website's error pill stays. */
export const askError = (now: number = Date.now()): void => { errorUntil = now + 6000; };
/** A screen that holds the person: a signature, a handover with its photos. Answers how to let go. */
export function holdAsk(): () => void { holds++; let on = true; return () => { if (on) { on = false; holds--; } }; }
/** What the person does now. */
export const askBusy = (s: { typing: boolean; sheet: boolean; /** the question is on the screen: its own buttons and lines do not take it away */ open?: boolean }, now: number = Date.now()): AskBusy =>
  (customer || pay || holds > 0 ? 'hold' : call || (!s.open && (saves > 0 || now < errorUntil)) || s.typing || s.sheet);
