// A question an agent asks a person, in the phone app (REQ-161): what holds it back. The rules of what shows are ../ask/model.ts, the same as the website's.
// With the app closed no phone lets an app fill the screen: there the alert shows, and the question opens when the app is opened.
import type { AskBusy } from '../ask/model.ts';
let call = false, customer = false, holds = 0;
/** A call rings or runs: the phone part of the app says so. */
export const setAskCall = (on: boolean): void => { call = on; };
/** A customer holds the device: nothing of the team shows. */
export const setAskQuiet = (on: boolean): void => { customer = on; };
/** A screen that holds the person: a signature, a handover with its photos. Answers how to let go. */
export function holdAsk(): () => void { holds++; let on = true; return () => { if (on) { on = false; holds--; } }; }
/** What the person does now. */
export const askBusy = (s: { typing: boolean; sheet: boolean }): AskBusy => (customer || holds > 0 ? 'hold' : call || s.typing || s.sheet);
